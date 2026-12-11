// Ingresos, bolsillos y ajuste del saldo. Todo en una sola clave que viaja
// entre dispositivos ("billetera"). Los gastos siguen en su propia clave
// ("gastos", ver storage/gastos.js) para no tocar lo que ya funcionaba.
//
// {
//   base: number,                    // ajuste del saldo (ver billetera/calculo.js)
//   ingresos:    [{ id, descripcion, monto, categoria, fecha }],
//   bolsillos:   [{ id, nombre, icono, color, meta, creado }],
//   movimientos: [{ id, bolsilloId, tipo: "guardar" | "sacar", monto, fecha }],
//   fijos:       [{ id, descripcion, monto, categoria, dia, bolsilloId, avisar, ultimoMes }],
// }
import AsyncStorage from "../sync/almacen";
import { baseParaDisponible, errorMovimiento, saldoBolsillo, saldos } from "../billetera/calculo";
import { idGastoFijo, pendientesFijo, ultimoMesAlCrear } from "../billetera/fijos";
import { crearCola } from "../utils/cola";
import { hoy } from "../utils/fechas";
import { agregarGastosConId, desvincularBolsillo, getGastos } from "./gastos";

const enSerie = crearCola();
const KEY = "billetera";

const nuevoId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const VACIA = { base: 0, ingresos: [], bolsillos: [], movimientos: [], fijos: [] };

export async function getBilletera() {
  const data = await AsyncStorage.getItem(KEY);
  const b = data ? JSON.parse(data) : {};
  return {
    base: Number(b.base) || 0,
    ingresos: Array.isArray(b.ingresos) ? b.ingresos : [],
    bolsillos: Array.isArray(b.bolsillos) ? b.bolsillos : [],
    movimientos: Array.isArray(b.movimientos) ? b.movimientos : [],
    fijos: Array.isArray(b.fijos) ? b.fijos : [],
  };
}

async function guardar(b) {
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...VACIA, ...b }));
  return b;
}

// ---------- Ingresos ----------

function limpiarIngreso(ingreso) {
  const descripcion = (ingreso.descripcion ?? "").trim();
  const monto = Number(ingreso.monto);
  if (!descripcion) throw new Error("Escribe de dónde viene la plata");
  if (!Number.isFinite(monto) || monto <= 0) throw new Error("El monto debe ser mayor que 0");
  return {
    descripcion,
    monto,
    categoria: ingreso.categoria || "Otro",
    fecha: ingreso.fecha || new Date().toISOString(),
  };
}

export const saveIngreso = enSerie(async (ingreso) => {
  const b = await getBilletera();
  b.ingresos.push({ id: nuevoId(), ...limpiarIngreso(ingreso) });
  return guardar(b);
});

export const updateIngreso = enSerie(async (id, cambios) => {
  const b = await getBilletera();
  b.ingresos = b.ingresos.map((i) =>
    i.id === id ? { ...i, ...limpiarIngreso({ ...i, ...cambios }) } : i,
  );
  return guardar(b);
});

export const deleteIngreso = enSerie(async (id) => {
  const b = await getBilletera();
  b.ingresos = b.ingresos.filter((i) => i.id !== id);
  return guardar(b);
});

// ---------- Bolsillos ----------

function limpiarBolsillo(bolsillo) {
  const nombre = (bolsillo.nombre ?? "").trim();
  if (!nombre) throw new Error("Ponle un nombre al bolsillo");
  if (nombre.length > 30) throw new Error("Máximo 30 letras");
  const meta = Number(bolsillo.meta);
  return {
    nombre,
    icono: bolsillo.icono || "wallet-outline",
    color: bolsillo.color || "#C6A8FF",
    meta: Number.isFinite(meta) && meta > 0 ? meta : null,
  };
}

export const crearBolsillo = enSerie(async (bolsillo) => {
  const b = await getBilletera();
  const repetido = b.bolsillos.some(
    (x) => x.nombre.toLowerCase() === (bolsillo.nombre ?? "").trim().toLowerCase(),
  );
  if (repetido) throw new Error("Ya tienes un bolsillo con ese nombre");
  b.bolsillos.push({ id: nuevoId(), creado: new Date().toISOString(), ...limpiarBolsillo(bolsillo) });
  return guardar(b);
});

export const editarBolsillo = enSerie(async (id, cambios) => {
  const b = await getBilletera();
  b.bolsillos = b.bolsillos.map((x) =>
    x.id === id ? { ...x, ...limpiarBolsillo({ ...x, ...cambios }) } : x,
  );
  return guardar(b);
});

// Borra el bolsillo y su historial: lo que le quedaba vuelve solo al
// disponible. Sus gastos se quedan, pero ahora cuentan como del disponible
// (así la cuenta da exacta) y los fijos que salían de él pasan al disponible.
export const eliminarBolsillo = enSerie(async (id) => {
  const b = await getBilletera();
  b.bolsillos = b.bolsillos.filter((x) => x.id !== id);
  b.movimientos = b.movimientos.filter((m) => m.bolsilloId !== id);
  b.fijos = b.fijos.map((f) => (f.bolsilloId === id ? { ...f, bolsilloId: null } : f));
  await desvincularBolsillo(id);
  return guardar(b);
});

/** Guarda plata en un bolsillo (sale del disponible) o la saca (vuelve). */
export const moverBolsillo = enSerie(async (bolsilloId, tipo, monto) => {
  const [b, gastos] = await Promise.all([getBilletera(), getGastos()]);
  if (!b.bolsillos.some((x) => x.id === bolsilloId)) throw new Error("Ese bolsillo ya no existe");
  const error = errorMovimiento({
    tipo,
    monto,
    disponible: saldos(b, gastos).disponible,
    saldo: saldoBolsillo(bolsilloId, b.movimientos, gastos),
  });
  if (error) throw new Error(error);
  b.movimientos.push({
    id: nuevoId(),
    bolsilloId,
    tipo: tipo === "sacar" ? "sacar" : "guardar",
    monto: Number(monto),
    fecha: new Date().toISOString(),
  });
  return guardar(b);
});

// ---------- Saldo ----------

/** "Hoy tengo $X disponibles": ajusta la base para que el disponible dé X. */
export const ajustarDisponible = enSerie(async (objetivo) => {
  const valor = Number(objetivo);
  if (!Number.isFinite(valor) || valor < 0) throw new Error("Escribe un monto de 0 o más");
  const [b, gastos] = await Promise.all([getBilletera(), getGastos()]);
  b.base = baseParaDisponible(b, gastos, valor);
  return guardar(b);
});

// ---------- Gastos fijos ----------

function limpiarFijo(fijo) {
  const descripcion = (fijo.descripcion ?? "").trim();
  const monto = Number(fijo.monto);
  const dia = Math.round(Number(fijo.dia));
  if (!descripcion) throw new Error("Escribe qué pagas (ej: Arriendo)");
  if (!Number.isFinite(monto) || monto <= 0) throw new Error("El monto debe ser mayor que 0");
  if (!(dia >= 1 && dia <= 31)) throw new Error("Elige un día del 1 al 31");
  return {
    descripcion,
    monto,
    categoria: fijo.categoria || "Otro",
    dia,
    bolsilloId: typeof fijo.bolsilloId === "string" && fijo.bolsilloId ? fijo.bolsilloId : null,
    avisar: fijo.avisar !== false,
  };
}

/**
 * Crea un gasto fijo. `yaPagado`: si el día de este mes ya pasó, ¿ya lo
 * pagaste? (no → se registra con el próximo aplicarFijos).
 */
export const crearFijo = enSerie(async ({ yaPagado = true, ...fijo }) => {
  const b = await getBilletera();
  const limpio = limpiarFijo(fijo);
  b.fijos.push({
    id: nuevoId(),
    ...limpio,
    ultimoMes: ultimoMesAlCrear(limpio.dia, hoy(), yaPagado),
  });
  return guardar(b);
});

// Editar no toca `ultimoMes`: lo ya registrado se queda como estaba
export const editarFijo = enSerie(async (id, cambios) => {
  const b = await getBilletera();
  b.fijos = b.fijos.map((f) => (f.id === id ? { ...f, ...limpiarFijo({ ...f, ...cambios }) } : f));
  return guardar(b);
});

// Los gastos que ya registró se quedan
export const eliminarFijo = enSerie(async (id) => {
  const b = await getBilletera();
  b.fijos = b.fijos.filter((f) => f.id !== id);
  return guardar(b);
});

// Mediodía local del día "YYYY-MM-DD", en ISO
function mediodia(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d, 12).toISOString();
}

/**
 * Registra como gasto cada mes pendiente de cada fijo (el día ya llegó y no
 * estaba registrado). Si el bolsillo no alcanza, sale del disponible.
 * Seguro de llamar las veces que sea. Devuelve cuántos gastos agregó.
 */
export const aplicarFijos = enSerie(async (hoyStr = hoy()) => {
  const b = await getBilletera();
  if (!b.fijos.length) return 0;
  const gastos = await getGastos();
  const existentes = new Set(gastos.map((g) => g.id));
  const vivos = new Set(b.bolsillos.map((x) => x.id));
  const nuevos = [];
  let cambio = false;

  for (const f of b.fijos) {
    const pendientes = pendientesFijo(f, hoyStr);
    if (!pendientes.length) continue;
    for (const p of pendientes) {
      const id = idGastoFijo(f.id, p.mes);
      if (existentes.has(id)) continue; // ya lo registró otro celular
      let bolsilloId = vivos.has(f.bolsilloId) ? f.bolsilloId : null;
      if (bolsilloId && saldoBolsillo(bolsilloId, b.movimientos, [...gastos, ...nuevos]) < f.monto)
        bolsilloId = null;
      nuevos.push({
        id,
        descripcion: f.descripcion,
        monto: f.monto,
        categoria: f.categoria,
        fecha: mediodia(p.fecha),
        bolsilloId,
        fijoId: f.id,
      });
    }
    f.ultimoMes = pendientes[pendientes.length - 1].mes;
    cambio = true;
  }

  if (nuevos.length) await agregarGastosConId(nuevos);
  if (cambio) await guardar(b);
  return nuevos.length;
});
