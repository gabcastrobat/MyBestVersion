// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { calcularMetas } from "../comida/metas";
import { crearCola } from "../utils/cola";
import { hoy, sumarDias } from "../utils/fechas";
import { quitarActividadDeHoy, registrarActividad } from "./actividades";

// Diario de comida: lo que comes, agua, ayuno y peso.
//
// comida_registros: { "YYYY-MM-DD": [Registro] }
//   Registro = { id, momento, nombre, items: [Item], calorias, proteina,
//                carbohidratos, grasa, fibra, porcion, foto, fuente, consejo, creadoEn }
//   Item     = { nombre, porcion, calorias, proteina, carbohidratos, grasa, fibra }
//   momento  = "desayuno" | "almuerzo" | "cena" | "snack"
//   fuente   = "foto" | "texto" | "manual" | "reciente"
//   foto     = uri LOCAL (no viaja a otros dispositivos: allá se ve un icono)
// comida_ajustes: { perfil, metas, ayunoHoras }
// comida_agua:    { "YYYY-MM-DD": ml }
// comida_ayuno:   { actual: { inicio, horas } | null, historial: [...] }
// comida_peso:    [{ fecha, kg }]

const enSerie = crearCola();
const K_REG = "comida_registros";
const K_AJUSTES = "comida_ajustes";
const K_AGUA = "comida_agua";
const K_AYUNO = "comida_ayuno";
const K_PESO = "comida_peso";

export const MOMENTOS = {
  desayuno: { nombre: "Desayuno", icono: "sunny-outline" },
  almuerzo: { nombre: "Almuerzo", icono: "restaurant-outline" },
  cena: { nombre: "Cena", icono: "moon-outline" },
  snack: { nombre: "Snacks", icono: "ice-cream-outline" },
};

/** Momento del día que corresponde a esta hora (para preseleccionarlo). */
export function momentoPorHora(fecha = new Date()) {
  const h = fecha.getHours();
  if (h < 11) return "desayuno";
  if (h < 16) return "almuerzo";
  if (h < 19) return "snack";
  return "cena";
}

function nuevoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function leer(clave, porDefecto) {
  const data = await AsyncStorage.getItem(clave);
  return data ? JSON.parse(data) : porDefecto;
}

async function escribir(clave, valor) {
  await AsyncStorage.setItem(clave, JSON.stringify(valor));
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0;
};

// ─── Metas ─────────────────────────────────────────────────────────────────
// El cálculo vive en comida/metas.js (JS puro, se prueba con Node)
export { ACTIVIDAD, OBJETIVOS, calcularMetas } from "../comida/metas";

export async function getAjustesComida() {
  return leer(K_AJUSTES, null);
}

/** Guarda el perfil y recalcula las metas (o usa `metas` si se editaron a mano). */
export const guardarAjustesComida = enSerie(async ({ perfil, metas, ayunoHoras }) => {
  const previo = (await getAjustesComida()) ?? {};
  const nuevos = {
    ...previo,
    ...(perfil && { perfil }),
    metas: metas ?? (perfil ? calcularMetas(perfil) : previo.metas),
    // Con metas escritas a mano, cambiar el peso ya no las recalcula
    metasManuales: metas ? true : perfil ? false : !!previo.metasManuales,
    ayunoHoras: ayunoHoras ?? previo.ayunoHoras ?? 16,
  };
  await escribir(K_AJUSTES, nuevos);
  if (perfil?.pesoKg) await anotarPesoSinCola(perfil.pesoKg);
  return nuevos;
});

// ─── Registros de comida ───────────────────────────────────────────────────

export function totalesDelDia(registros) {
  const t = { calorias: 0, proteina: 0, carbohidratos: 0, grasa: 0, fibra: 0 };
  for (const r of registros) for (const k of Object.keys(t)) t[k] += r[k] ?? 0;
  for (const k of Object.keys(t)) t[k] = Math.round(t[k]);
  return t;
}

/** Suma los items y aplica la porción (0,5x, 1x, 2x...). */
export function totalesDeItems(items, porcion = 1) {
  const t = { calorias: 0, proteina: 0, carbohidratos: 0, grasa: 0, fibra: 0 };
  for (const i of items) for (const k of Object.keys(t)) t[k] += num(i[k]);
  for (const k of Object.keys(t)) t[k] = Math.round(t[k] * porcion);
  return t;
}

export async function getRegistrosDelDia(fecha = hoy()) {
  const todos = await leer(K_REG, {});
  return todos[fecha] ?? [];
}

/** Comidas distintas de los últimos 30 días, más recientes primero. */
export async function getRecientes(limite = 15) {
  const todos = await leer(K_REG, {});
  const desde = sumarDias(hoy(), -30);
  const vistos = new Set();
  const salida = [];
  for (const fecha of Object.keys(todos).sort().reverse()) {
    if (fecha < desde) break;
    for (const r of [...todos[fecha]].reverse()) {
      const clave = r.nombre.toLowerCase();
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      salida.push(r);
      if (salida.length >= limite) return salida;
    }
  }
  return salida;
}

function limpiarItems(items) {
  return (items ?? [])
    .filter((i) => i?.nombre?.trim())
    .slice(0, 20)
    .map((i) => ({
      nombre: String(i.nombre).trim().slice(0, 80),
      porcion: String(i.porcion ?? "").trim().slice(0, 60),
      calorias: num(i.calorias),
      proteina: num(i.proteina),
      carbohidratos: num(i.carbohidratos),
      grasa: num(i.grasa),
      fibra: num(i.fibra),
    }));
}

/**
 * Guarda una comida en `fecha` (hoy por defecto). Si se registra hoy, cuenta
 * para el juego (XP), igual que una tarea.
 */
export const agregarRegistro = enSerie(async (datos, fecha = hoy()) => {
  const nombre = datos.nombre?.trim();
  if (!nombre) throw new Error("Ponle un nombre a la comida.");
  const items = limpiarItems(datos.items);
  if (!items.length) throw new Error("Agrega al menos un alimento.");
  const porcion = Number(datos.porcion) > 0 ? Number(datos.porcion) : 1;

  const registro = {
    id: nuevoId(),
    momento: MOMENTOS[datos.momento] ? datos.momento : momentoPorHora(),
    nombre: nombre.slice(0, 80),
    items,
    porcion,
    ...totalesDeItems(items, porcion),
    foto: datos.foto ?? null,
    fuente: datos.fuente ?? "manual",
    consejo: datos.consejo?.slice(0, 300) ?? null,
    creadoEn: new Date().toISOString(),
  };
  const todos = await leer(K_REG, {});
  todos[fecha] = [...(todos[fecha] ?? []), registro];
  await escribir(K_REG, todos);
  if (fecha === hoy()) await registrarActividad("comida", { id: registro.id, nombre: registro.nombre });
  return registro;
});

export const actualizarRegistro = enSerie(async (fecha, id, cambios) => {
  const todos = await leer(K_REG, {});
  todos[fecha] = (todos[fecha] ?? []).map((r) => {
    if (r.id !== id) return r;
    const items = cambios.items ? limpiarItems(cambios.items) : r.items;
    const porcion = Number(cambios.porcion) > 0 ? Number(cambios.porcion) : r.porcion ?? 1;
    return {
      ...r,
      ...(cambios.nombre?.trim() && { nombre: cambios.nombre.trim().slice(0, 80) }),
      ...(MOMENTOS[cambios.momento] && { momento: cambios.momento }),
      items,
      porcion,
      ...totalesDeItems(items, porcion),
    };
  });
  await escribir(K_REG, todos);
  return todos[fecha];
});

export const eliminarRegistro = enSerie(async (fecha, id) => {
  const todos = await leer(K_REG, {});
  todos[fecha] = (todos[fecha] ?? []).filter((r) => r.id !== id);
  if (!todos[fecha].length) delete todos[fecha];
  await escribir(K_REG, todos);
  if (fecha === hoy()) await quitarActividadDeHoy("comida", id);
  return todos[fecha] ?? [];
});

// ─── Agua ──────────────────────────────────────────────────────────────────

export async function getAgua(fecha = hoy()) {
  const agua = await leer(K_AGUA, {});
  return agua[fecha] ?? 0;
}

/** Suma (o resta) ml de agua. Cumplir la meta hoy da XP una vez. */
export const sumarAgua = enSerie(async (ml, fecha = hoy()) => {
  const agua = await leer(K_AGUA, {});
  const antes = agua[fecha] ?? 0;
  const ahora = Math.max(0, Math.min(10000, antes + ml));
  agua[fecha] = ahora;
  // Solo se guardan los últimos 60 días
  const limite = sumarDias(hoy(), -60);
  for (const f of Object.keys(agua)) if (f < limite) delete agua[f];
  await escribir(K_AGUA, agua);

  if (fecha === hoy()) {
    const meta = (await getAjustesComida())?.metas?.aguaMl ?? 2000;
    const item = { id: `agua-${fecha}`, nombre: "Meta de agua" };
    if (antes < meta && ahora >= meta) await registrarActividad("agua", item);
    if (antes >= meta && ahora < meta) await quitarActividadDeHoy("agua", item.id);
  }
  return ahora;
});

// ─── Ayuno intermitente ────────────────────────────────────────────────────

export const PLANES_AYUNO = [12, 14, 16, 18, 20];

export async function getAyuno() {
  return leer(K_AYUNO, { actual: null, historial: [] });
}

export const empezarAyuno = enSerie(async (horas) => {
  const a = await getAyuno();
  if (a.actual) return a;
  a.actual = { inicio: new Date().toISOString(), horas };
  await escribir(K_AYUNO, a);
  return a;
});

/** Termina el ayuno en curso. Si llegó a la meta, cuenta para el juego. */
export const terminarAyuno = enSerie(async () => {
  const a = await getAyuno();
  if (!a.actual) return a;
  const fin = new Date();
  const horasHechas = (fin - new Date(a.actual.inicio)) / 3600000;
  const cumplido = horasHechas >= a.actual.horas;
  const ayuno = {
    id: nuevoId(),
    inicio: a.actual.inicio,
    fin: fin.toISOString(),
    meta: a.actual.horas,
    horas: Math.round(horasHechas * 10) / 10,
    cumplido,
  };
  a.historial = [ayuno, ...a.historial].slice(0, 60);
  a.actual = null;
  await escribir(K_AYUNO, a);
  if (cumplido) {
    await registrarActividad("ayuno", { id: ayuno.id, nombre: `Ayuno de ${ayuno.meta} h` });
  }
  return a;
});

export const cancelarAyuno = enSerie(async () => {
  const a = await getAyuno();
  a.actual = null;
  await escribir(K_AYUNO, a);
  return a;
});

// ─── Peso ──────────────────────────────────────────────────────────────────

export async function getPesos() {
  return leer(K_PESO, []);
}

async function anotarPesoSinCola(kg) {
  const valor = Math.round(Number(kg) * 10) / 10;
  if (!(valor >= 20 && valor <= 400)) throw new Error("Escribe un peso entre 20 y 400 kg.");
  const fecha = hoy();
  const pesos = (await getPesos()).filter((p) => p.fecha !== fecha);
  pesos.push({ fecha, kg: valor });
  pesos.sort((a, b) => a.fecha.localeCompare(b.fecha));
  await escribir(K_PESO, pesos.slice(-365));
  return pesos;
}

/** Anota el peso de hoy y, si hay perfil, recalcula las metas con él. */
export const anotarPeso = enSerie(async (kg) => {
  const pesos = await anotarPesoSinCola(kg);
  const ajustes = await getAjustesComida();
  if (ajustes?.perfil && !ajustes.metasManuales) {
    const perfil = { ...ajustes.perfil, pesoKg: pesos[pesos.length - 1].kg };
    await escribir(K_AJUSTES, { ...ajustes, perfil, metas: calcularMetas(perfil) });
  }
  return pesos;
});
