// Eventos del calendario estilo Google Calendar: convierte lo que la app ya
// guarda (tareas programadas, hábitos con hora, Mi día) en bloques con
// inicio y fin, y los acomoda lado a lado cuando se cruzan.
// JS puro (sin React Native) para probarlo con node: scripts/probar-calendario.mjs
//
// Un evento:
// {
//   id: "tarea:<id>" | "habito:<id>" | "midia:<id>" | "ext:<cal>:<uid>:<fecha>:<inicio>",
//   tipo: "tarea" | "habito" | "midia" | "externo",
//   titulo, fecha: "YYYY-MM-DD",
//   inicio: minutos desde medianoche | null  (null = "todo el día": va arriba)
//   fin:    minutos desde medianoche | null
//   hecho: boolean, vencida: boolean,
//   prioridad?: "Alta" | "Media" | "Baja"   (solo tareas)
//   refId: id original (para abrirlo)
//   // Solo los de Google Calendar (tipo "externo"), que traen su propio color:
//   color?, calId?, calNombre?, lugar?
// }

import { tocaElDia } from "../juego/reglas.js";
import { sumarDias } from "../utils/fechas.js";
import { aMinutos, DURACION_POR_DEFECTO, esFechaValida } from "../utils/tareasProgramadas.js";

const FIN_DEL_DIA = 24 * 60;

// Duración de los bloques que no guardan duración propia
export const DURACION_HABITO = 30;
export const DURACION_MIDIA = 15;

// Alto mínimo (en minutos) con el que se dibuja un bloque: uno de 15 min
// sería ilegible. El acomodo lado a lado usa este mínimo, así dos bloques
// cortos seguidos no se tapan.
export const MINUTOS_MIN_VISIBLE = 30;

const finDe = (inicio, duracion) => Math.min(inicio + duracion, FIN_DEL_DIA);

function eventosTareas(tareas, fecha, hoyStr) {
  return tareas
    .filter((t) => esFechaValida(t.fecha) && t.fecha === fecha)
    .map((t) => {
      const inicio = aMinutos(t.hora);
      return {
        id: `tarea:${t.id}`,
        tipo: "tarea",
        titulo: t.nombre,
        fecha,
        inicio,
        fin: inicio === null ? null : finDe(inicio, t.duracion || DURACION_POR_DEFECTO),
        hecho: !!t.completada,
        vencida: !t.completada && fecha < hoyStr,
        prioridad: t.prioridad,
        avisar: !!t.avisar,
        refId: t.id,
      };
    });
}

// Los hábitos con hora se repiten en sus días. En días pasados solo se
// muestran los que hiciste (si no, saldrían hábitos de antes de crearlos).
function eventosHabitos(plan, fecha, hoyStr) {
  if (!plan?.habitos) return [];
  return plan.habitos
    .filter((h) => {
      if (aMinutos(h.hora) === null) return false;
      const hecho = !!h.dias?.[fecha];
      if (fecha < hoyStr) return hecho;
      return tocaElDia(h, fecha) || hecho;
    })
    .map((h) => {
      const inicio = aMinutos(h.hora);
      return {
        id: `habito:${h.id}`,
        tipo: "habito",
        titulo: h.nombre,
        fecha,
        inicio,
        fin: finDe(inicio, DURACION_HABITO),
        hecho: !!h.dias?.[fecha],
        vencida: false,
        refId: h.id,
      };
    });
}

// Mi día: la rutina diaria + lo agregado solo ese día (misma regla que
// itemsDelDia de storage/miDia.js, copiada aquí para no arrastrar
// AsyncStorage a un archivo puro). Pasado: solo lo hecho.
function eventosMiDia(miDia, fecha, hoyStr) {
  if (!miDia) return [];
  const hechos = new Set(miDia.hechos?.[fecha] ?? []);
  const items = [...(miDia.rutina ?? []), ...(miDia.extras?.[fecha] ?? [])];
  return items
    .filter((i) => aMinutos(i.hora) !== null && (fecha >= hoyStr || hechos.has(i.id)))
    .map((i) => {
      const inicio = aMinutos(i.hora);
      return {
        id: `midia:${i.id}`,
        tipo: "midia",
        titulo: i.nombre,
        fecha,
        inicio,
        fin: finDe(inicio, DURACION_MIDIA),
        hecho: hechos.has(i.id),
        vencida: false,
        refId: i.id,
      };
    });
}

// Calendarios de afuera (Google): ya vienen agrupados por día desde
// calendario/ics.js → { "YYYY-MM-DD": [{ uid, titulo, lugar, inicio, fin, calId, color, calNombre }] }
function eventosExternos(externos, fecha) {
  return (externos?.[fecha] ?? []).map((e) => ({
    id: `ext:${e.calId}:${e.uid}:${fecha}:${e.inicio ?? "dia"}`,
    tipo: "externo",
    titulo: e.titulo,
    fecha,
    inicio: e.inicio,
    fin: e.fin,
    hecho: false,
    vencida: false,
    refId: e.uid,
    calId: e.calId,
    color: e.color,
    calNombre: e.calNombre,
    lugar: e.lugar ?? null,
  }));
}

/**
 * Todos los eventos de `fecha`: primero los de todo el día, después por hora.
 * @param {{ tareas?: object[], plan?: object, miDia?: object, externos?: object }} datos
 */
export function eventosDelDia(datos, fecha, hoyStr) {
  const eventos = [
    ...eventosTareas(datos.tareas ?? [], fecha, hoyStr),
    ...eventosHabitos(datos.plan, fecha, hoyStr),
    ...eventosMiDia(datos.miDia, fecha, hoyStr),
    ...eventosExternos(datos.externos, fecha),
  ];
  return eventos.sort((a, b) => (a.inicio ?? -1) - (b.inicio ?? -1));
}

/**
 * Acomoda los eventos con hora en columnas, como Google Calendar: los que se
 * cruzan se reparten el ancho. Cada evento sale con `col` (su columna) y
 * `cols` (cuántas columnas tiene su grupo). Los de todo el día se ignoran.
 */
export function distribuir(eventos) {
  const conHora = eventos
    .filter((e) => e.inicio !== null)
    .sort(
      (a, b) => a.inicio - b.inicio || b.fin - b.inicio - (a.fin - a.inicio),
    );
  const resultado = [];
  let grupo = [];
  let finGrupo = -1;
  let finPorColumna = [];

  const cerrarGrupo = () => {
    const cols = Math.max(...grupo.map((g) => g.col)) + 1;
    for (const g of grupo) resultado.push({ ...g, cols });
    grupo = [];
    finPorColumna = [];
    finGrupo = -1;
  };

  for (const e of conHora) {
    const finVisible = Math.max(e.fin, e.inicio + MINUTOS_MIN_VISIBLE);
    // No se cruza con nada del grupo actual → el grupo se cierra
    if (grupo.length && e.inicio >= finGrupo) cerrarGrupo();
    let col = finPorColumna.findIndex((fin) => fin <= e.inicio);
    if (col === -1) {
      col = finPorColumna.length;
      finPorColumna.push(finVisible);
    } else {
      finPorColumna[col] = finVisible;
    }
    grupo.push({ ...e, col });
    finGrupo = Math.max(finGrupo, finVisible);
  }
  if (grupo.length) cerrarGrupo();
  return resultado;
}

/**
 * Vista "Agenda": los próximos `dias` días desde `desde`, cada uno con sus
 * eventos. Incluye los días vacíos (la pantalla decide si los muestra, porque
 * los filtros pueden vaciar un día).
 * @returns {{ fecha: string, eventos: object[] }[]}
 */
export function agenda(datos, desde, dias, hoyStr) {
  return Array.from({ length: dias }, (_, i) => {
    const fecha = sumarDias(desde, i);
    return { fecha, eventos: eventosDelDia(datos, fecha, hoyStr) };
  });
}

/**
 * Lo que viene de los calendarios de Google para la tarjeta de Hoy.
 * Hoy: los de todo el día y los que no han terminado (el que está pasando
 * sale con `enCurso`), máximo `max`. Si hoy ya no queda nada, el primero de
 * mañana en `manana`.
 * @param {object} porDia  { "YYYY-MM-DD": [{ titulo, inicio, fin, ... }] }
 * @param {number} ahoraMin minutos desde medianoche
 * @returns {{ hoy: object[], manana: object|null }}
 */
export function proximosEventos(porDia, hoyStr, ahoraMin, max = 3) {
  const orden = (a, b) => (a.inicio ?? -1) - (b.inicio ?? -1);
  const hoy = (porDia?.[hoyStr] ?? [])
    .filter((e) => e.inicio === null || (e.fin > e.inicio ? e.fin > ahoraMin : e.inicio >= ahoraMin))
    .map((e) => ({ ...e, enCurso: e.inicio !== null && e.inicio <= ahoraMin && ahoraMin < e.fin }))
    .sort(orden)
    .slice(0, max);
  const manana = hoy.length ? null : ([...(porDia?.[sumarDias(hoyStr, 1)] ?? [])].sort(orden)[0] ?? null);
  return { hoy, manana };
}

/** "7:30 PM" a partir de minutos desde medianoche (para la grilla). */
export function minutosAHora(minutos) {
  const h24 = Math.floor(minutos / 60) % 24;
  const m = minutos % 60;
  const periodo = h24 >= 12 ? "PM" : "AM";
  return `${h24 % 12 || 12}:${String(m).padStart(2, "0")} ${periodo}`;
}
