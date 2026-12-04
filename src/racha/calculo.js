// Racha general: días SEGUIDOS en los que avanzaste en tus objetivos.
// JS puro (sin React Native) para poder probarlo con node:
//   npm run test:racha
//
// Distinta a la racha de cada hábito (storage/plan.js → racha()): esa mide
// un hábito; esta mide si ese día hiciste ALGO que te acerque a tus metas.
//
// ¿Qué cuenta como "avanzar"? Marcar un hábito (completo o mínimo), completar
// una tarea, terminar un entreno o un bloque de enfoque. Comer, gastar o tomar
// agua no cuentan: se registran, pero no son un objetivo cumplido.
//
// Igual que en los hábitos, hoy NO rompe la racha mientras no se acabe el día:
// si ayer ibas en 5 y hoy todavía no marcas nada, sigues en 5 (en peligro).

import { tocaElDia } from "../juego/reglas.js";
import { diaAnterior, sumarDias } from "../utils/fechas.js";

// Tipos del historial de actividades que suman a la racha.
// "rutina" es el nombre viejo de los hábitos (antes de unificarlos).
export const TIPOS_QUE_CUENTAN = new Set([
  "habito",
  "rutina",
  "tarea",
  "entreno",
  "enfoque",
]);

// Metas que se celebran (y que el aviso usa para motivar: "faltan 2 para 7")
export const HITOS = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365, 500, 1000];

/**
 * Días ("YYYY-MM-DD") en los que avanzaste.
 * @param {{ habitos: Array<{ dias: Object }> } | null} plan
 * @param {Array<{ tipo: string, fecha: string }>} actividades
 * @returns {Set<string>}
 */
export function diasActivos(plan, actividades) {
  const dias = new Set();
  // Los hábitos se miran también en su propio historial: un hábito marcado
  // antes de que existiera el historial de actividades igual cuenta
  for (const h of plan?.habitos ?? []) {
    for (const f of Object.keys(h.dias ?? {})) dias.add(f);
  }
  for (const a of actividades ?? []) {
    if (a?.fecha && TIPOS_QUE_CUENTAN.has(a.tipo)) dias.add(a.fecha);
  }
  return dias;
}

/**
 * Racha actual y mejor racha.
 * @param {Set<string>} activos  de diasActivos()
 * @param {string} hoyStr        "YYYY-MM-DD"
 * @returns {{ actual: number, mejor: number, hoyHecho: boolean, enPeligro: boolean }}
 *   enPeligro: hay racha y hoy todavía no sumas (se pierde a medianoche)
 */
export function calcularRacha(activos, hoyStr) {
  const hoyHecho = activos.has(hoyStr);

  // Actual: desde hoy (o desde ayer si hoy aún no) hacia atrás
  let fecha = hoyHecho ? hoyStr : diaAnterior(hoyStr);
  let actual = 0;
  // Máximo ~3 años hacia atrás, por si acaso
  for (let i = 0; i < 1100 && activos.has(fecha); i++) {
    actual++;
    fecha = diaAnterior(fecha);
  }

  // Mejor: la tirada más larga de toda la historia (sin contar días futuros,
  // por si el reloj de otro celular estaba adelantado)
  const ordenadas = [...activos].filter((f) => f <= hoyStr).sort();
  let mejor = 0;
  let tirada = 0;
  let anterior = null;
  for (const f of ordenadas) {
    tirada = anterior && sumarDias(anterior, 1) === f ? tirada + 1 : 1;
    mejor = Math.max(mejor, tirada);
    anterior = f;
  }

  return {
    actual,
    mejor: Math.max(mejor, actual),
    hoyHecho,
    enPeligro: actual > 0 && !hoyHecho,
  };
}

/** El siguiente hito por encima de `n` (o null si ya pasaste el último). */
export function siguienteHito(n) {
  return HITOS.find((h) => h > n) ?? null;
}

/**
 * Los últimos `n` días (de más viejo a hoy) para la tira de puntos:
 * [{ fecha, activo }]
 */
export function ultimosDias(activos, hoyStr, n = 7) {
  return Array.from({ length: n }, (_, i) => {
    const fecha = sumarDias(hoyStr, i - (n - 1));
    return { fecha, activo: activos.has(fecha) };
  });
}

/** Hábitos que tocan en `fecha` (para el aviso de la mañana de ese día). */
export function habitosQueTocan(plan, fecha) {
  return (plan?.habitos ?? []).filter((h) => tocaElDia(h, fecha));
}

/** "1 día" / "5 días" */
export function textoDias(n) {
  return `${n} ${n === 1 ? "día" : "días"}`;
}

/**
 * Frase corta según el estado (tarjeta de Hoy y widgets).
 * @param {{ actual: number, mejor: number, hoyHecho: boolean }} r
 */
export function fraseRacha(r) {
  if (r.actual === 0) return "Marca algo hoy y arranca tu racha";
  if (!r.hoyHecho) {
    return `Marca algo hoy para llegar a ${textoDias(r.actual + 1)}`;
  }
  const hito = siguienteHito(r.actual);
  if (HITOS.includes(r.actual)) return `¡${textoDias(r.actual)}! Hito desbloqueado`;
  if (r.actual >= r.mejor && r.actual > 1) return "Es tu mejor racha. Sigue así";
  if (hito) {
    const faltan = hito - r.actual;
    return `Faltan ${textoDias(faltan)} para ${hito}`;
  }
  return "Hoy ya sumaste";
}

/**
 * Texto del aviso de la noche de HOY (cuando todavía no sumas).
 * @param {{ actual: number }} r
 * @param {string[]} pendientes  nombres de lo que falta hoy
 */
export function avisoNocheHoy(r, pendientes) {
  const sugerencia = pendientes.length
    ? ` Lo más rápido: ${pendientes[0]}.`
    : " Un hábito en versión mínima basta.";
  if (r.actual > 0) {
    return {
      titulo: `🔥 Tu racha de ${textoDias(r.actual)} está en peligro`,
      cuerpo: `Se pierde a medianoche si no marcas nada hoy.${sugerencia}`,
    };
  }
  return {
    titulo: "🌱 Todavía estás a tiempo",
    cuerpo: `Marca una cosa hoy y arrancas tu racha.${sugerencia}`,
  };
}

/** Texto del aviso de la noche de un día futuro (no se sabe la racha aún). */
export function avisoNocheFuturo() {
  return {
    titulo: "🔥 ¿Ya sumaste hoy?",
    cuerpo: "Marca un hábito o una tarea antes de medianoche y tu racha sigue viva.",
  };
}

/**
 * Texto del aviso de la mañana.
 * @param {number} cuantos  hábitos que tocan ese día
 * @param {number | null} racha  la racha actual si el aviso es de HOY o mañana
 */
export function avisoManana(cuantos, racha) {
  const conRacha = racha ? ` Vas en ${textoDias(racha)} 🔥.` : "";
  if (cuantos === 0) {
    return {
      titulo: "🌅 Buenos días",
      cuerpo: `Hoy no tienes hábitos fijos: una tarea o un bloque de enfoque también suma.${conRacha}`,
    };
  }
  return {
    titulo: "🌅 Tus objetivos de hoy",
    cuerpo: `Hoy te tocan ${cuantos} ${cuantos === 1 ? "hábito" : "hábitos"}. Empieza por el más fácil.${conRacha}`,
  };
}
