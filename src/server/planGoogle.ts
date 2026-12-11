// Tareas → Google Calendar: qué crear, cambiar o borrar. Lógica PURA (sin
// red ni base de datos) para probarla con node: scripts/probar-google-tareas.mjs.
// Quien hace las llamadas a Google es src/server/googleCalendar.ts.
import { aMinutos, DURACION_POR_DEFECTO, esFechaValida } from "../utils/tareasProgramadas.js";

export type Tarea = {
  id: string;
  nombre?: string;
  prioridad?: string;
  fecha?: string | null;
  hora?: string | null;
  duracion?: number | null;
  completada?: boolean;
};

/** Lo que ya está en Google por cada tarea (tabla google_eventos). */
export type Mapeo = {
  tarea_id: string;
  evento_id: string;
  huella: string;
  completada: boolean;
  fecha: string;
};

export type EventoGoogle = {
  summary: string;
  description: string;
  start: { date: string } | { dateTime: string; timeZone: string };
  end: { date: string } | { dateTime: string; timeZone: string };
  reminders: { useDefault: false; overrides: [] };
  extendedProperties: { private: { tareaId: string } };
};

export type Plan = {
  crear: { tarea: Tarea; evento: EventoGoogle; huella: string }[];
  actualizar: { tarea: Tarea; eventoId: string; evento: EventoGoogle; huella: string }[];
  borrar: { tareaId: string; eventoId: string }[];
  olvidar: string[];
};

const pad = (n: number) => String(n).padStart(2, "0");

function sumarDias(fecha: string, n: number) {
  const [y, m, d] = fecha.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// "2026-12-11" + 1290 min → "2026-12-11T21:30:00" (pasa al otro día si hace falta)
function fechaHora(fecha: string, minutos: number) {
  const dias = Math.floor(minutos / 1440);
  const resto = minutos - dias * 1440;
  return `${sumarDias(fecha, dias)}T${pad(Math.floor(resto / 60))}:${pad(resto % 60)}:00`;
}

/** "YYYY-MM-DD" de hoy en la zona de la persona (el servidor corre en UTC). */
export function hoyEn(zona: string, ahora = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
  } catch {
    return ahora.toISOString().slice(0, 10);
  }
}

/** ¿Es un nombre de zona que entiende Intl? (ej: "America/Bogota") */
export function zonaValida(zona: unknown): zona is string {
  if (typeof zona !== "string" || !zona || zona.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

/**
 * La tarea como evento de Google. Sin hora → todo el día (Google toma `end`
 * como exclusivo: termina al día siguiente). Con hora → su duración o 1 h.
 * Sin recordatorios de Google: la app ya avisa (si no, llegarían dos).
 */
export function eventoDeTarea(t: Tarea, zona: string): EventoGoogle {
  const nombre = (t.nombre ?? "").trim() || "Tarea";
  const inicio = aMinutos(t.hora ?? null);
  const duracion = Number(t.duracion) > 0 ? Number(t.duracion) : DURACION_POR_DEFECTO;
  const fecha = t.fecha as string;
  return {
    summary: `${t.completada ? "✓ " : ""}${nombre}`,
    description: `${t.prioridad ? `Prioridad: ${t.prioridad}\n` : ""}Creada en MyBestVersion. Para cambiarla, edítala en la app.`,
    start: inicio === null ? { date: fecha } : { dateTime: fechaHora(fecha, inicio), timeZone: zona },
    end:
      inicio === null
        ? { date: sumarDias(fecha, 1) }
        : { dateTime: fechaHora(fecha, inicio + duracion), timeZone: zona },
    reminders: { useDefault: false, overrides: [] },
    extendedProperties: { private: { tareaId: String(t.id) } },
  };
}

// Huella: si no cambia, no se llama a Google
export const huellaDe = (e: EventoGoogle) => JSON.stringify([e.summary, e.description, e.start, e.end]);

const vaAGoogle = (t: Tarea) => !!t && typeof t.id === "string" && esFechaValida(t.fecha);

/**
 * Compara las tareas con lo que ya está en Google.
 * - Tarea con fecha y sin evento → crear; con evento distinto → actualizar.
 * - Tarea que desaparece: si estaba completada (la app borra las completadas
 *   cada día) o su día ya pasó, el evento se queda en Google y solo se olvida.
 *   Si estaba pendiente y era de hoy en adelante, la borraste → se borra.
 * - Tarea que sigue pero le quitaste la fecha → se borra de Google.
 */
export function planSincronizacion(tareas: unknown, mapeos: Mapeo[], hoyStr: string, zona: string): Plan {
  const lista = (Array.isArray(tareas) ? tareas : []) as Tarea[];
  const porId = new Map(lista.filter((t) => t && typeof t.id === "string").map((t) => [t.id, t]));
  const mapeoDe = new Map(mapeos.map((m) => [m.tarea_id, m]));
  const plan: Plan = { crear: [], actualizar: [], borrar: [], olvidar: [] };

  for (const t of porId.values()) {
    if (!vaAGoogle(t)) continue;
    const evento = eventoDeTarea(t, zona);
    const huella = huellaDe(evento);
    const m = mapeoDe.get(t.id);
    if (!m) plan.crear.push({ tarea: t, evento, huella });
    else if (m.huella !== huella) plan.actualizar.push({ tarea: t, eventoId: m.evento_id, evento, huella });
  }

  for (const m of mapeos) {
    const t = porId.get(m.tarea_id);
    if (t && vaAGoogle(t)) continue;
    if (t) plan.borrar.push({ tareaId: m.tarea_id, eventoId: m.evento_id });
    else if (m.completada || m.fecha < hoyStr) plan.olvidar.push(m.tarea_id);
    else plan.borrar.push({ tareaId: m.tarea_id, eventoId: m.evento_id });
  }
  return plan;
}
