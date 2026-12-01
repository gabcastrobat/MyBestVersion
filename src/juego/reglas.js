// Reglas del juego (funciones puras: no tocan el almacenamiento).
//
// La mecánica sigue a Habitica (código abierto, HabitRPG/habitica):
// - XP para subir de nivel: misma curva (25·nivel hasta el 4, 150 en el 5,
//   después una parábola redondeada a decenas).
// - Cada cosa completada da XP = delta · prioridad · 6 y oro = delta · prioridad.
// - "delta" sale del VALOR de la tarea: 0,9747^valor. Lo que haces siempre
//   vale cada vez menos (sube su valor) y lo que descuidas vale más.
// - Los hábitos diarios que no haces quitan salud; al subir de nivel te curas.
// - Si la salud llega a 0 te desmayas: bajas un nivel y pierdes el oro.
//
// La diferencia con Habitica es el tono: la comida NUNCA quita salud. Como en
// las apps de nutrición amables, registrar lo que comes solo suma.

export const SALUD_MAX = 50;
export const NIVEL_MAX = 100;
export const VALOR_MIN = -47.27;
export const VALOR_MAX = 21.27;
export const PROB_CRITICO = 0.05;
export const MULT_CRITICO = 1.5;
// Solo las primeras comidas del día dan XP: no premia comer más veces.
export const COMIDAS_CON_PREMIO = 4;

/** XP que hace falta para pasar del nivel `nivel` al siguiente. */
export function xpParaSubir(nivel) {
  if (nivel < 5) return 25 * nivel;
  if (nivel === 5) return 150;
  return Math.round((nivel ** 2 * 0.25 + 10 * nivel + 139.75) / 10) * 10;
}

export function limitarValor(v) {
  return Math.min(VALOR_MAX, Math.max(VALOR_MIN, v ?? 0));
}

/** Cuánto pesa completar algo con este valor (1 cuando el valor es 0). */
export function delta(valor) {
  return 0.9747 ** limitarValor(valor);
}

// Prioridad = dificultad. En Habitica: fácil 1, media 1,5, difícil 2.
const PRIORIDAD_TAREA = { Baja: 1, Media: 1.5, Alta: 2 };

/**
 * Prioridad de una actividad según su tipo y datos.
 * `item` es lo que se registró en el historial (ver storage/actividades.js).
 */
export function prioridadDe(tipo, item = {}) {
  switch (tipo) {
    case "tarea":
      return PRIORIDAD_TAREA[item.prioridad] ?? 1;
    case "habito":
    case "rutina":
      // La versión mínima cuenta, pero vale la mitad
      if (item.marca === "minimo") return item.ancla ? 1 : 0.75;
      return item.ancla ? 2 : 1.5;
    case "entreno":
      return 2;
    case "ayuno":
      return 1.5;
    case "agua":
      return 1;
    case "comida":
      return 0.5;
    case "dia_balanceado":
      return 1.5;
    default:
      return 1;
  }
}

// Los hábitos recuerdan su valor (se repiten); lo demás arranca en 0 siempre.
export function usaValor(tipo) {
  return tipo === "habito" || tipo === "rutina";
}

/**
 * Calcula la ganancia de completar algo. `azar` se inyecta para poder probarlo.
 * @returns {{ xp, oro, critico, deltaValor }}
 */
export function calcularGanancia({ tipo, item, valor = 0, racha = 0, azar = Math.random }) {
  const d = delta(valor);
  const prioridad = prioridadDe(tipo, item);
  const critico = azar() < PROB_CRITICO;
  const mult = critico ? MULT_CRITICO : 1;

  const xp = Math.round(d * prioridad * mult * 6);

  // Bonus de racha de Habitica: +1% por día seguido, mínimo +1 de oro
  const oroBase = d * prioridad * mult;
  let oro = oroBase;
  if (racha > 0) {
    oro = oroBase * (1 + racha / 100);
    if (oro - oroBase < 1) oro = oroBase + 1;
  }
  return {
    xp: Math.max(1, xp),
    oro: Math.round(oro * 100) / 100,
    critico,
    deltaValor: usaValor(tipo) ? d : 0,
  };
}

/**
 * Daño por un hábito diario que no se hizo. Fórmula de Habitica:
 * delta · prioridad · 2, mínimo 1. `valor` baja con cada fallo, así que
 * descuidar el mismo hábito duele cada vez más.
 */
export function calcularDanio({ valor = 0, ancla = false }) {
  const d = delta(valor);
  const prioridad = ancla ? 1.5 : 1;
  const danio = Math.ceil(d * prioridad * 2);
  return { danio: Math.max(1, danio), deltaValor: -d };
}

/** Suma XP y resuelve las subidas de nivel. Devuelve el estado nuevo. */
export function sumarXp(stats, xp) {
  let { nivel, xp: actual, salud } = stats;
  actual += xp;
  let subidas = 0;
  while (nivel < NIVEL_MAX && actual >= xpParaSubir(nivel)) {
    actual -= xpParaSubir(nivel);
    nivel++;
    subidas++;
  }
  // Al subir de nivel la salud se llena (igual que en Habitica)
  if (subidas > 0) salud = SALUD_MAX;
  // Deshacer algo puede dejar XP negativa: se baja de nivel
  while (actual < 0 && nivel > 1) {
    nivel--;
    actual += xpParaSubir(nivel);
  }
  if (actual < 0) actual = 0;
  return { ...stats, nivel, xp: actual, salud, subidas };
}

/** Resta salud. Si llega a 0, desmayo: baja un nivel y pierde el oro. */
export function restarSalud(stats, danio) {
  const salud = stats.salud - danio;
  if (salud > 0) return { ...stats, salud, desmayo: false };
  return {
    ...stats,
    nivel: Math.max(1, stats.nivel - 1),
    xp: 0,
    oro: 0,
    salud: SALUD_MAX,
    desmayo: true,
  };
}

// ─── Tienda ────────────────────────────────────────────────────────────────

export const ARTICULOS = {
  pocion: {
    id: "pocion",
    nombre: "Poción de salud",
    descripcion: "Recupera 15 de salud.",
    icono: "flask-outline",
    costo: 25,
  },
  protector: {
    id: "protector",
    nombre: "Protector de racha",
    descripcion: "Si un día se te pasa todo, este escudo absorbe el daño.",
    icono: "shield-checkmark-outline",
    costo: 40,
  },
};

// ─── Logros ────────────────────────────────────────────────────────────────
// `cumple(e)` recibe el estado del juego completo.

const c = (e, k) => e.contadores?.[k] ?? 0;

export const LOGROS = [
  { id: "primer_paso", titulo: "Primer paso", desc: "Completa tu primera actividad", icono: "footsteps-outline", cumple: (e) => c(e, "total") >= 1 },
  { id: "nivel_5", titulo: "Aprendiz", desc: "Llega al nivel 5", icono: "star-outline", cumple: (e) => e.nivel >= 5 },
  { id: "nivel_10", titulo: "Constante", desc: "Llega al nivel 10", icono: "star-half-outline", cumple: (e) => e.nivel >= 10 },
  { id: "nivel_25", titulo: "Leyenda del cuy", desc: "Llega al nivel 25", icono: "star", cumple: (e) => e.nivel >= 25 },
  { id: "tareas_25", titulo: "Tachador", desc: "Completa 25 tareas", icono: "checkmark-done-outline", cumple: (e) => c(e, "tarea") >= 25 },
  { id: "tareas_100", titulo: "Imparable", desc: "Completa 100 tareas", icono: "rocket-outline", cumple: (e) => c(e, "tarea") >= 100 },
  { id: "habitos_50", titulo: "Hábito de acero", desc: "Marca 50 hábitos", icono: "repeat-outline", cumple: (e) => c(e, "habito") >= 50 },
  { id: "racha_7", titulo: "Semana perfecta", desc: "Una racha de 7 días en un hábito", icono: "flame-outline", cumple: (e) => (e.rachaMax ?? 0) >= 7 },
  { id: "racha_30", titulo: "Mes de fuego", desc: "Una racha de 30 días en un hábito", icono: "flame", cumple: (e) => (e.rachaMax ?? 0) >= 30 },
  { id: "entreno_10", titulo: "Gym rat", desc: "Termina 10 entrenos", icono: "barbell-outline", cumple: (e) => c(e, "entreno") >= 10 },
  { id: "comida_1", titulo: "Buen provecho", desc: "Registra tu primera comida", icono: "restaurant-outline", cumple: (e) => c(e, "comida") >= 1 },
  { id: "comida_50", titulo: "Diario del sabor", desc: "Registra 50 comidas", icono: "book-outline", cumple: (e) => c(e, "comida") >= 50 },
  { id: "agua_7", titulo: "Hidratado", desc: "Cumple tu meta de agua 7 veces", icono: "water-outline", cumple: (e) => c(e, "agua") >= 7 },
  { id: "ayuno_5", titulo: "Paciencia", desc: "Completa 5 ayunos", icono: "timer-outline", cumple: (e) => c(e, "ayuno") >= 5 },
  { id: "balance_7", titulo: "Equilibrio", desc: "7 días dentro de tu meta de calorías", icono: "nutrition-outline", cumple: (e) => c(e, "dia_balanceado") >= 7 },
  { id: "oro_100", titulo: "Ahorrador", desc: "Gana 100 de oro en total", icono: "cash-outline", cumple: (e) => c(e, "oroGanado") >= 100 },
  { id: "resiliente", titulo: "Resiliente", desc: "Levántate después de un desmayo", icono: "medkit-outline", cumple: (e) => c(e, "desmayos") >= 1 },
];

/** Logros que se cumplen ahora y todavía no estaban desbloqueados. */
export function logrosNuevos(estado) {
  const ya = estado.logros ?? {};
  return LOGROS.filter((l) => !ya[l.id] && l.cumple(estado));
}

/** Título según el nivel, para mostrar junto al nombre. */
export function tituloDeNivel(nivel) {
  if (nivel >= 50) return "Maestro";
  if (nivel >= 25) return "Leyenda";
  if (nivel >= 15) return "Veterano";
  if (nivel >= 10) return "Guerrero";
  if (nivel >= 5) return "Aprendiz";
  return "Novato";
}
