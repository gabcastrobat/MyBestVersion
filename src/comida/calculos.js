// Cálculos de nutrición (JS puro, se prueba con node). Nada de React aquí.

// Factores de actividad estándar para pasar del metabolismo basal al gasto diario
export const ACTIVIDAD = {
  sedentaria: {
    nombre: "Sedentaria",
    desc: "Casi todo el día sentado",
    factor: 1.2,
  },
  ligera: {
    nombre: "Ligera",
    desc: "Caminas o entrenas 1-3 días",
    factor: 1.375,
  },
  moderada: { nombre: "Moderada", desc: "Entrenas 3-5 días", factor: 1.55 },
  alta: { nombre: "Alta", desc: "Entrenas 6-7 días", factor: 1.725 },
};

export const OBJETIVOS = {
  bajar: { nombre: "Bajar de peso", ajuste: -450 },
  mantener: { nombre: "Mantenerme", ajuste: 0 },
  subir: { nombre: "Ganar masa", ajuste: 300 },
};

// Reparto de calorías entre proteína / carbohidratos / grasa (suman 1).
// "alto_proteina" y "bajo_carbo" son los modos que piden los usuarios de BitePal.
export const ENFOQUES = {
  equilibrado: { nombre: "Equilibrado", p: 0.25, c: 0.5, g: 0.25 },
  alto_proteina: { nombre: "Alto en proteína", p: 0.35, c: 0.4, g: 0.25 },
  bajo_carbo: { nombre: "Bajo en carbos", p: 0.3, c: 0.2, g: 0.5 },
};

// kcal por gramo de cada macro
const KCAL = { p: 4, c: 4, g: 9 };

export const METAS_POR_DEFECTO = {
  calorias: 2000,
  proteina: 125,
  carbohidratos: 250,
  grasa: 56,
  aguaMl: 2000,
  vasoMl: 250,
  enfoque: "equilibrado",
  ayunoHoras: 16,
};

/**
 * Metabolismo basal con la fórmula de Mifflin-St Jeor (la más usada hoy).
 * sexo: "hombre" | "mujer"
 */
export function metabolismoBasal({ sexo, edad, alturaCm, pesoKg }) {
  const base = 10 * pesoKg + 6.25 * alturaCm - 5 * edad;
  return sexo === "mujer" ? base - 161 : base + 5;
}

/**
 * Calcula las metas diarias a partir del perfil corporal.
 * Nunca baja de 1200 kcal: menos que eso no es una meta sana sin un profesional.
 */
export function calcularMetas(perfil, enfoque = "equilibrado") {
  const tmb = metabolismoBasal(perfil);
  const factor = ACTIVIDAD[perfil.actividad]?.factor ?? 1.375;
  const ajuste = OBJETIVOS[perfil.objetivo]?.ajuste ?? 0;
  const calorias = Math.max(
    1200,
    Math.round((tmb * factor + ajuste) / 10) * 10,
  );
  const reparto = ENFOQUES[enfoque] ?? ENFOQUES.equilibrado;
  // Agua: ~35 ml por kg, redondeado a vasos de 250 ml
  const aguaMl = Math.round((perfil.pesoKg * 35) / 250) * 250;
  return {
    calorias,
    proteina: Math.round((calorias * reparto.p) / KCAL.p),
    carbohidratos: Math.round((calorias * reparto.c) / KCAL.c),
    grasa: Math.round((calorias * reparto.g) / KCAL.g),
    aguaMl: Math.min(4000, Math.max(1500, aguaMl)),
    enfoque,
  };
}

/** Valida el perfil corporal. Devuelve un mensaje de error o null. */
export function errorPerfil(p) {
  if (!["hombre", "mujer"].includes(p.sexo)) return "Elige una opción en sexo.";
  if (!(p.edad >= 14 && p.edad <= 100)) return "La edad va de 14 a 100 años.";
  if (!(p.alturaCm >= 120 && p.alturaCm <= 230))
    return "La altura va de 120 a 230 cm.";
  if (!(p.pesoKg >= 30 && p.pesoKg <= 300)) return "El peso va de 30 a 300 kg.";
  if (!ACTIVIDAD[p.actividad]) return "Elige tu nivel de actividad.";
  if (!OBJETIVOS[p.objetivo]) return "Elige tu objetivo.";
  return null;
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Suma calorías y macros de una lista de alimentos. */
export function sumarItems(items = []) {
  return items.reduce(
    (t, i) => ({
      calorias: t.calorias + num(i.calorias),
      proteina: t.proteina + num(i.proteina),
      carbohidratos: t.carbohidratos + num(i.carbohidratos),
      grasa: t.grasa + num(i.grasa),
    }),
    { calorias: 0, proteina: 0, carbohidratos: 0, grasa: 0 },
  );
}

/** Totales del día (todas las comidas). */
export function totalesDelDia(dia) {
  return sumarItems((dia?.comidas ?? []).flatMap((c) => c.items));
}

/**
 * Una comida es "baja en carbos" si menos del 20 % de sus calorías vienen
 * de carbohidratos (y tiene al menos algo de calorías para opinar).
 */
export function esBajaEnCarbos(items) {
  const t = sumarItems(items);
  if (t.calorias < 50) return false;
  return (t.carbohidratos * 4) / t.calorias < 0.2;
}

/**
 * ¿El día quedó dentro de la meta? ±10 % de las calorías. Se usa para el
 * cuy y las estadísticas, nunca para castigar (comer no quita vida).
 */
export function dentroDeMeta(totales, metas) {
  if (!metas.calorias || totales.calorias === 0) return false;
  return Math.abs(totales.calorias - metas.calorias) <= metas.calorias * 0.1;
}

/** Deja un alimento con números limpios (no negativos, redondeados). */
export function limpiarItem(i) {
  const r = (v, dec = 0) => {
    const n = Math.max(0, num(v));
    const f = 10 ** dec;
    return Math.round(n * f) / f;
  };
  return {
    nombre:
      String(i.nombre ?? "Alimento")
        .trim()
        .slice(0, 80) || "Alimento",
    porcion: String(i.porcion ?? "")
      .trim()
      .slice(0, 40),
    calorias: Math.min(r(i.calorias), 5000),
    proteina: Math.min(r(i.proteina, 1), 500),
    carbohidratos: Math.min(r(i.carbohidratos, 1), 800),
    grasa: Math.min(r(i.grasa, 1), 400),
  };
}

/**
 * Estado del ayuno en curso.
 * @returns {{ horas: number, progreso: number, cumplido: boolean, faltaMs: number }}
 */
export function estadoAyuno(ayuno, ahora = new Date()) {
  const ms = ahora.getTime() - new Date(ayuno.inicio).getTime();
  const metaMs = ayuno.metaHoras * 3600_000;
  return {
    horas: ms / 3600_000,
    progreso: Math.min(1, Math.max(0, ms / metaMs)),
    cumplido: ms >= metaMs,
    faltaMs: Math.max(0, metaMs - ms),
  };
}

/** "3 h 05 min" */
export function formatoDuracion(ms) {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = String(totalMin % 60).padStart(2, "0");
  return h > 0 ? `${h} h ${m} min` : `${totalMin % 60} min`;
}

/** Momento del día sugerido según la hora (para no preguntarlo siempre). */
export function momentoSugerido(fecha = new Date()) {
  const h = fecha.getHours();
  if (h < 11) return "desayuno";
  if (h < 16) return "almuerzo";
  if (h < 18) return "snack";
  return "cena";
}

export const MOMENTOS = {
  desayuno: { nombre: "Desayuno", icono: "cafe-outline" },
  almuerzo: { nombre: "Almuerzo", icono: "restaurant-outline" },
  cena: { nombre: "Cena", icono: "moon-outline" },
  snack: { nombre: "Snack", icono: "nutrition-outline" },
};
