// Jefe semanal. JS puro (se prueba con node scripts/probar-juego.mjs).
//
// Cada lunes aparece un jefe nuevo. Toda la XP que ganas en la semana le
// hace el mismo daño; si lo vences antes del domingo te da un premio extra.
// Si se escapa no pasa nada malo: el lunes llega otro. Desmarcar algo le
// devuelve la vida que le habías quitado (mientras no esté vencido).

import { inicioSemana } from "../utils/fechas.js";

export const JEFES = [
  {
    id: "procrastinador",
    nombre: "El Procrastinador",
    icono: "hourglass-outline",
    frase: "Mañana empiezas, ¿no? Eso dijiste la semana pasada.",
  },
  {
    id: "sofa",
    nombre: "Dragón del Sofá",
    icono: "bed-outline",
    frase: "Quédate un ratito más. Solo uno.",
  },
  {
    id: "scroll",
    nombre: "Kraken del Scroll",
    icono: "phone-portrait-outline",
    frase: "Un video más y ya. Lo prometo.",
  },
  {
    id: "excusas",
    nombre: "Señor Excusas",
    icono: "chatbubbles-outline",
    frase: "Hoy no es buen día. Mejor el lunes.",
  },
  {
    id: "cansancio",
    nombre: "Gólem del Cansancio",
    icono: "cloudy-night-outline",
    frase: "Estás agotado. Para qué intentarlo.",
  },
  {
    id: "desorden",
    nombre: "Hidra del Desorden",
    icono: "file-tray-full-outline",
    frase: "Corta una tarea y salen dos.",
  },
  {
    id: "perfeccion",
    nombre: "Espectro del Perfeccionismo",
    icono: "diamond-outline",
    frase: "Si no sale perfecto, mejor ni lo hagas.",
  },
];

export const PREMIO_JEFE = { xp: 50, oro: 30 };

/**
 * Vida del jefe según tu nivel: 220 en nivel 1, +20 por nivel. Alguien con
 * 3 hábitos diarios y unas tareas lo vence hacia el jueves o viernes.
 */
export function vidaJefe(nivel) {
  return 200 + 20 * Math.max(1, nivel);
}

// Número de semana absoluto del lunes "YYYY-MM-DD" (para rotar los jefes)
function numeroSemana(lunes) {
  const [a, m, d] = lunes.split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / (7 * 86_400_000));
}

/** Jefe nuevo para la semana que empieza el lunes `lunes`. */
export function jefeDeLaSemana(lunes, nivel) {
  const n = JEFES.length;
  const j = JEFES[((numeroSemana(lunes) % n) + n) % n];
  const hpMax = vidaJefe(nivel);
  return {
    semana: lunes,
    id: j.id,
    nombre: j.nombre,
    icono: j.icono,
    frase: j.frase,
    hpMax,
    hp: hpMax,
    golpes: {}, // clave del premio → daño que hizo (para deshacer)
    vencidoEn: null,
  };
}

/**
 * Jefe vigente para mostrar: el guardado si es de esta semana; si no, el
 * que toca (aún sin guardar: se guarda con el primer golpe).
 */
export function jefeActual(p, ahora = new Date()) {
  const lunes = inicioSemana(ahora);
  if (p.jefe?.semana === lunes) return p.jefe;
  return jefeDeLaSemana(lunes, p.nivel);
}

/** Resultado de la semana anterior: { nombre, vencido } o null. */
export function jefeAnterior(p, ahora = new Date()) {
  const lunes = inicioSemana(ahora);
  if (p.jefe && p.jefe.semana !== lunes) {
    return { nombre: p.jefe.nombre, vencido: !!p.jefe.vencidoEn, semana: p.jefe.semana };
  }
  return p.jefeAnterior ?? null;
}

/**
 * Deja al personaje con el jefe de esta semana (si el guardado es viejo,
 * pasa a `jefeAnterior`). No modifica `p`.
 */
export function conJefeDeLaSemana(p, ahora = new Date()) {
  const lunes = inicioSemana(ahora);
  if (p.jefe?.semana === lunes) return p;
  return {
    ...p,
    jefe: jefeDeLaSemana(lunes, p.nivel),
    jefeAnterior: jefeAnterior(p, ahora),
  };
}
