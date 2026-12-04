// Tareas programadas: tareas con fecha (y opcionalmente hora) a futuro, que
// además avisan con una notificación. JS puro (sin React Native) para poder
// probarlo con node: scripts/probar-tareas.mjs
//
// Campos que se agregan a la tarea (todos opcionales, las tareas viejas no
// los tienen y siguen funcionando igual):
//   fecha:  "2026-12-10" | null   → día en que toca
//   hora:   "3:30 PM"    | null   → hora del aviso (mismo formato que hábitos)
//   avisar: boolean               → manda notificación ese día
//   duracion: minutos | null      → alto del bloque en el calendario (con hora)
//
// Regla de oro: una tarea PENDIENTE con fecha posterior a hoy es "programada"
// y no cuenta para el día de hoy. Si la completas antes, pasa a la lista de
// hoy (la hiciste hoy) y el reset diario la limpia mañana como a cualquiera.

const FECHA_VALIDA = /^\d{4}-\d{2}-\d{2}$/;
const HORA_VALIDA = /^\d{1,2}:\d{2} (AM|PM)$/;

// Si la tarea tiene fecha pero no hora, el aviso llega a esta hora
export const HORA_AVISO_POR_DEFECTO = "8:00 AM";

// Duración por defecto de una tarea con hora (como un evento de Google Calendar)
export const DURACION_POR_DEFECTO = 60;

// Cuántos avisos de tareas se programan como máximo (los más cercanos).
// iOS solo guarda 64 notificaciones programadas para TODA la app (hábitos,
// alarmas, Mi día...), así que no hay que acapararlas. La ventana se corre
// hacia adelante cada vez que se abre la app.
export const MAX_AVISOS_TAREAS = 20;

export const esFechaValida = (f) => typeof f === "string" && FECHA_VALIDA.test(f);
export const esHoraValida = (h) => typeof h === "string" && HORA_VALIDA.test(h);

// "7:30 PM" → { h: 19, m: 30 }. (Igual que parseHora de notificaciones.js,
// copiado aquí para no arrastrar expo-notifications a un archivo puro.)
function partirHora(hora) {
  const [tiempo, periodo] = hora.split(" ");
  const [hh, mm] = tiempo.split(":").map(Number);
  let h = hh % 12;
  if (periodo === "PM") h += 12;
  return { h, m: mm || 0 };
}

/** ¿Está pendiente y le toca un día posterior a `hoyStr`? */
export function esProgramada(t, hoyStr) {
  return !t.completada && esFechaValida(t.fecha) && t.fecha > hoyStr;
}

/** ¿Pendiente y su día ya pasó? */
export function estaVencida(t, hoyStr) {
  return !t.completada && esFechaValida(t.fecha) && t.fecha < hoyStr;
}

/** Las tareas que cuentan para hoy: todo menos lo programado a futuro. */
export function tareasDeHoy(tareas, hoyStr) {
  return tareas.filter((t) => !esProgramada(t, hoyStr));
}

/** "7:30 PM" → minutos desde medianoche (1170). Hora inválida o null → null. */
export function aMinutos(hora) {
  if (!esHoraValida(hora)) return null;
  const { h, m } = partirHora(hora);
  return h * 60 + m;
}

/** Minutos desde medianoche, para ordenar. Sin hora → al final del día. */
function minutos(hora) {
  return aMinutos(hora) ?? 24 * 60 + 1;
}

/** Las programadas a futuro, de la más cercana a la más lejana. */
export function tareasProgramadas(tareas, hoyStr) {
  return tareas
    .filter((t) => esProgramada(t, hoyStr))
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) || minutos(a.hora) - minutos(b.hora),
    );
}

/** Momento exacto del aviso (Date local). Sin hora → 8:00 AM de ese día. */
export function momentoAviso(t) {
  const [a, mes, d] = t.fecha.split("-").map(Number);
  const { h, m } = partirHora(esHoraValida(t.hora) ? t.hora : HORA_AVISO_POR_DEFECTO);
  return new Date(a, mes - 1, d, h, m, 0, 0);
}

/**
 * Los avisos que hay que programar desde `desde` (Date): uno por tarea
 * pendiente con fecha y aviso, solo los que aún no pasaron, los más
 * cercanos primero y como mucho `max`.
 * @returns {{ id: string, tarea: object, cuando: Date }[]}
 */
export function avisosTareas(tareas, desde = new Date(), max = MAX_AVISOS_TAREAS) {
  return tareas
    .filter((t) => !t.completada && t.avisar && esFechaValida(t.fecha))
    .map((t) => ({ id: t.id, tarea: t, cuando: momentoAviso(t) }))
    .filter((a) => a.cuando > desde)
    .sort((a, b) => a.cuando - b.cuando)
    .slice(0, max);
}

/**
 * Agrupa por fecha: { "2026-12-10": [tarea, ...] }. Solo pendientes con
 * fecha (las completadas ya salen en el calendario como actividad del día
 * en que se hicieron).
 */
export function programadasPorFecha(tareas) {
  const porFecha = {};
  for (const t of tareas) {
    if (t.completada || !esFechaValida(t.fecha)) continue;
    (porFecha[t.fecha] ??= []).push(t);
  }
  for (const lista of Object.values(porFecha)) {
    lista.sort((a, b) => minutos(a.hora) - minutos(b.hora));
  }
  return porFecha;
}

/**
 * Limpia los campos de programación que llegan de la pantalla.
 * Sin fecha no hay hora ni aviso. Lanza error si algo viene mal formado.
 */
export function limpiarProgramacion({ fecha = null, hora = null, avisar = false, duracion = null }) {
  if (fecha === null || fecha === undefined || fecha === "") {
    return { fecha: null, hora: null, avisar: false, duracion: null };
  }
  if (!esFechaValida(fecha)) throw new Error("La fecha de la tarea no es válida");
  if (hora && !esHoraValida(hora)) throw new Error("La hora de la tarea no es válida");
  // Sin hora no hay bloque: la duración solo vale con hora (5 min a 12 h)
  const minutosDuracion = Number(duracion);
  return {
    fecha,
    hora: hora || null,
    avisar: !!avisar,
    duracion: hora
      ? Number.isFinite(minutosDuracion) && minutosDuracion > 0
        ? Math.min(Math.max(Math.round(minutosDuracion), 5), 12 * 60)
        : DURACION_POR_DEFECTO
      : null,
  };
}
