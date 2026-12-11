// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { crearCola } from "../utils/cola";

// Todas las escrituras de este archivo pasan por la misma cola: así dos
// cambios casi simultáneos no se pisan (ver utils/cola.js).
const enSerie = crearCola();

const KEY = "gastos";

export async function getGastos() {
  const data = await AsyncStorage.getItem(KEY);
  return data ? JSON.parse(data) : [];
}

// Valida y deja solo los campos conocidos. `fecha` es ISO; si no llega se usa
// ahora (así se puede registrar un gasto de ayer eligiendo el día).
// `bolsilloId`: se pagó desde ese bolsillo (null = del disponible).
// `fijoId`: lo registró solo un gasto fijo (ver billetera/fijos.js).
function limpiar(gasto) {
  const descripcion = (gasto.descripcion ?? "").trim();
  const monto = Number(gasto.monto);
  if (!descripcion) throw new Error("Escribe en qué gastaste");
  if (!Number.isFinite(monto) || monto <= 0)
    throw new Error("El monto debe ser mayor que 0");
  return {
    descripcion,
    monto,
    categoria: gasto.categoria || "Otro",
    fecha: gasto.fecha || new Date().toISOString(),
    bolsilloId: typeof gasto.bolsilloId === "string" && gasto.bolsilloId ? gasto.bolsilloId : null,
    ...(gasto.fijoId ? { fijoId: gasto.fijoId } : {}),
  };
}

export const saveGasto = enSerie(async (gasto) => {
  const gastos = await getGastos();
  const nuevo = {
    // Tiempo + sufijo aleatorio, para que dos gastos nunca compartan id
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...limpiar(gasto),
  };
  gastos.push(nuevo);
  await AsyncStorage.setItem(KEY, JSON.stringify(gastos));
  return nuevo;
});

// Edita un gasto (descripción, monto, categoría o fecha). Conserva el id.
export const updateGasto = enSerie(async (id, cambios) => {
  const gastos = await getGastos();
  const actualizados = gastos.map((g) =>
    g.id === id ? { ...g, ...limpiar({ ...g, ...cambios }) } : g,
  );
  await AsyncStorage.setItem(KEY, JSON.stringify(actualizados));
  return actualizados;
});

/**
 * Agrega gastos que ya traen su id (los de gastos fijos). Si ya existe uno
 * con ese id no lo repite: así dos celulares no registran el mismo dos veces.
 * Devuelve cuántos agregó.
 */
export const agregarGastosConId = enSerie(async (lista) => {
  const gastos = await getGastos();
  const ids = new Set(gastos.map((g) => g.id));
  const nuevos = lista.filter((g) => g.id && !ids.has(g.id)).map((g) => ({ id: g.id, ...limpiar(g) }));
  if (!nuevos.length) return 0;
  await AsyncStorage.setItem(KEY, JSON.stringify([...gastos, ...nuevos]));
  return nuevos.length;
});

/** Al borrar un bolsillo: sus gastos pasan a contar como del disponible. */
export const desvincularBolsillo = enSerie(async (bolsilloId) => {
  const gastos = await getGastos();
  if (!gastos.some((g) => g.bolsilloId === bolsilloId)) return;
  const actualizados = gastos.map((g) => (g.bolsilloId === bolsilloId ? { ...g, bolsilloId: null } : g));
  await AsyncStorage.setItem(KEY, JSON.stringify(actualizados));
});

export const deleteGasto = enSerie(async (id) => {
  const gastos = await getGastos();
  const filtrados = gastos.filter((g) => g.id !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(filtrados));
  return filtrados;
});

// Presupuesto mensual: { mensual: number | null }. Viaja entre dispositivos.
const KEY_PRESUPUESTO = "gastos_presupuesto";

export async function getPresupuesto() {
  const data = await AsyncStorage.getItem(KEY_PRESUPUESTO);
  const p = data ? JSON.parse(data) : null;
  const mensual = Number(p?.mensual);
  return { mensual: Number.isFinite(mensual) && mensual > 0 ? mensual : null };
}

// `mensual` null o 0 = sin presupuesto
export const setPresupuesto = enSerie(async (mensual) => {
  const valor = Number(mensual);
  const limpio = { mensual: Number.isFinite(valor) && valor > 0 ? valor : null };
  await AsyncStorage.setItem(KEY_PRESUPUESTO, JSON.stringify(limpio));
  return limpio;
});
