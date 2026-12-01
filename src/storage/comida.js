// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import {
  estadoAyuno,
  limpiarItem,
  METAS_POR_DEFECTO,
  MOMENTOS,
} from "../comida/calculos";
import { MAX_COMIDAS_CON_PREMIO } from "../juego/reglas";
import { crearCola } from "../utils/cola";
import { hoy, sumarDias } from "../utils/fechas";
import { premiar, quitarPremio } from "./personaje";

// Módulo Comida (estilo BitePal): comidas con calorías y macros, agua,
// ayuno intermitente, peso y metas. Todo en UNA clave, como el plan.
// {
//   version: 1,
//   metas: { calorias, proteina, carbohidratos, grasa, aguaMl, vasoMl, enfoque, ayunoHoras },
//   perfil: { sexo, edad, alturaCm, pesoKg, actividad, objetivo } | null,
//   dias: {
//     "2026-11-30": {
//       comidas: [{ id, momento, nombre, items: [{ nombre, porcion, calorias,
//                  proteina, carbohidratos, grasa }], origen, creadaEn }],
//       aguaMl: 750,
//     },
//   },
//   pesos: [{ fecha, kg }],                          // uno por día
//   ayuno: { activo: { inicio, metaHoras } | null,
//            historial: [{ inicio, fin, metaHoras, cumplido }] },
// }
// Las FOTOS no se guardan: solo lo que la IA leyó de ellas.

const enSerie = crearCola();
const KEY = "comida";
const DIAS_GUARDADOS = 400;

function nuevoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function inicial() {
  return {
    version: 1,
    metas: { ...METAS_POR_DEFECTO },
    perfil: null,
    dias: {},
    pesos: [],
    ayuno: { activo: null, historial: [] },
  };
}

export async function getComida() {
  const data = await AsyncStorage.getItem(KEY);
  if (!data) return inicial();
  const c = JSON.parse(data);
  const base = inicial();
  return {
    ...base,
    ...c,
    metas: { ...base.metas, ...(c.metas ?? {}) },
    ayuno: { ...base.ayuno, ...(c.ayuno ?? {}) },
  };
}

// Guarda y, de paso, olvida los días de hace más de ~13 meses
async function guardar(c) {
  const limite = sumarDias(hoy(), -DIAS_GUARDADOS);
  const dias = Object.fromEntries(
    Object.entries(c.dias).filter(([f]) => f >= limite),
  );
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...c, dias }));
}

const diaVacio = () => ({ comidas: [], aguaMl: 0 });

// ─── Comidas ────────────────────────────────────────────────────────────────

/**
 * Registra una comida. `datos` = { momento, nombre, items, origen }.
 * origen: "foto" | "texto" | "manual" | "repetida"
 * Devuelve { comida, guardada } para que el cuy reaccione a `guardada`.
 */
export const agregarComida = enSerie(async (datos, fecha = hoy()) => {
  const items = (datos.items ?? []).map(limpiarItem).filter((i) => i.nombre);
  if (items.length === 0) throw new Error("Agrega al menos un alimento.");
  const c = await getComida();
  const dia = c.dias[fecha] ?? diaVacio();
  const guardada = {
    id: nuevoId(),
    momento: MOMENTOS[datos.momento] ? datos.momento : "snack",
    nombre:
      datos.nombre?.trim().slice(0, 80) ||
      items
        .map((i) => i.nombre)
        .join(", ")
        .slice(0, 80),
    items,
    origen: datos.origen ?? "manual",
    creadaEn: new Date().toISOString(),
  };
  c.dias[fecha] = { ...dia, comidas: [...dia.comidas, guardada] };
  await guardar(c);

  // Juego: solo las primeras comidas del día dan premio
  if (c.dias[fecha].comidas.length <= MAX_COMIDAS_CON_PREMIO) {
    await premiar(`comida:${guardada.id}:${fecha}`, {
      tipo: "comida",
      texto: `Registraste: ${guardada.nombre}`,
      contador: "comidas",
    });
  }
  return { comida: c, guardada };
});

/** Edita nombre, momento o alimentos de una comida ya registrada. */
export const editarComida = enSerie(async (fecha, id, cambios) => {
  const c = await getComida();
  const dia = c.dias[fecha];
  if (!dia) return c;
  const items = cambios.items ? cambios.items.map(limpiarItem) : null;
  if (items && items.length === 0)
    throw new Error("Una comida necesita al menos un alimento.");
  dia.comidas = dia.comidas.map((m) =>
    m.id === id
      ? {
          ...m,
          ...(cambios.nombre?.trim() && {
            nombre: cambios.nombre.trim().slice(0, 80),
          }),
          ...(MOMENTOS[cambios.momento] && { momento: cambios.momento }),
          ...(items && { items }),
        }
      : m,
  );
  await guardar(c);
  return c;
});

export const eliminarComida = enSerie(async (fecha, id) => {
  const c = await getComida();
  const dia = c.dias[fecha];
  if (!dia) return c;
  const comida = dia.comidas.find((m) => m.id === id);
  dia.comidas = dia.comidas.filter((m) => m.id !== id);
  await guardar(c);
  if (comida) await quitarPremio(`comida:${id}:${fecha}`, comida.nombre);
  return c;
});

/**
 * Comidas recientes distintas (por nombre) para repetirlas con un toque,
 * como el "registrar otra vez" de BitePal. Función pura.
 */
export function comidasRecientes(c, limite = 8) {
  const vistos = new Set();
  const salida = [];
  const fechas = Object.keys(c.dias).sort().reverse();
  for (const f of fechas) {
    for (const m of [...c.dias[f].comidas].reverse()) {
      const k = m.nombre.toLowerCase();
      if (vistos.has(k)) continue;
      vistos.add(k);
      salida.push(m);
      if (salida.length >= limite) return salida;
    }
  }
  return salida;
}

// ─── Agua ───────────────────────────────────────────────────────────────────

/** Suma (o resta, con delta negativo) agua de hoy. Nunca baja de 0. */
export const sumarAgua = enSerie(async (deltaMl, fecha = hoy()) => {
  const c = await getComida();
  const dia = c.dias[fecha] ?? diaVacio();
  const antes = dia.aguaMl;
  const despues = Math.max(0, Math.min(10000, antes + deltaMl));
  c.dias[fecha] = { ...dia, aguaMl: despues };
  await guardar(c);

  const meta = c.metas.aguaMl;
  const clave = `agua:meta:${fecha}`;
  if (antes < meta && despues >= meta) {
    await premiar(clave, {
      tipo: "agua_meta",
      texto: "Meta de agua cumplida",
      contador: "aguaMetas",
    });
  } else if (antes >= meta && despues < meta) {
    await quitarPremio(clave, "Meta de agua");
  }
  return c;
});

// ─── Ayuno intermitente ─────────────────────────────────────────────────────

export const iniciarAyuno = enSerie(async (metaHoras) => {
  const c = await getComida();
  if (c.ayuno.activo) return c;
  const horas = Math.min(
    72,
    Math.max(1, Math.round(metaHoras || c.metas.ayunoHoras)),
  );
  c.ayuno = {
    ...c.ayuno,
    activo: { inicio: new Date().toISOString(), metaHoras: horas },
  };
  c.metas = { ...c.metas, ayunoHoras: horas };
  await guardar(c);
  return c;
});

/** Termina el ayuno en curso. Si llegó a la meta, da premio. */
export const terminarAyuno = enSerie(async () => {
  const c = await getComida();
  const activo = c.ayuno.activo;
  if (!activo) return c;
  const ahora = new Date();
  const { cumplido } = estadoAyuno(activo, ahora);
  c.ayuno = {
    activo: null,
    historial: [
      { ...activo, fin: ahora.toISOString(), cumplido },
      ...c.ayuno.historial,
    ].slice(0, 100),
  };
  await guardar(c);
  if (cumplido) {
    await premiar(`ayuno:${activo.inicio}:${hoy()}`, {
      tipo: "ayuno",
      texto: `Ayuno de ${activo.metaHoras} h completado`,
      contador: "ayunos",
    });
  }
  return c;
});

/** Cancela sin registrar (si lo iniciaste por error). */
export const cancelarAyuno = enSerie(async () => {
  const c = await getComida();
  c.ayuno = { ...c.ayuno, activo: null };
  await guardar(c);
  return c;
});

// ─── Peso ───────────────────────────────────────────────────────────────────

export const registrarPeso = enSerie(async (kg, fecha = hoy()) => {
  const valor = Math.round(Number(kg) * 10) / 10;
  if (!(valor >= 30 && valor <= 300))
    throw new Error("El peso va de 30 a 300 kg.");
  const c = await getComida();
  c.pesos = [...c.pesos.filter((p) => p.fecha !== fecha), { fecha, kg: valor }]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(-365);
  if (c.perfil) c.perfil = { ...c.perfil, pesoKg: valor };
  await guardar(c);
  await premiar(`peso:dia:${fecha}`, {
    tipo: "peso",
    texto: "Registraste tu peso",
    contador: "pesos",
  });
  return c;
});

// ─── Metas ──────────────────────────────────────────────────────────────────

/** Guarda metas (y el perfil corporal si se usó la calculadora). */
export const guardarMetas = enSerie(async (metas, perfil) => {
  const c = await getComida();
  const n = (v, min, max) =>
    Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
  c.metas = {
    ...c.metas,
    calorias: n(metas.calorias ?? c.metas.calorias, 800, 6000),
    proteina: n(metas.proteina ?? c.metas.proteina, 0, 500),
    carbohidratos: n(metas.carbohidratos ?? c.metas.carbohidratos, 0, 800),
    grasa: n(metas.grasa ?? c.metas.grasa, 0, 400),
    aguaMl: n(metas.aguaMl ?? c.metas.aguaMl, 500, 6000),
    vasoMl: n(metas.vasoMl ?? c.metas.vasoMl, 100, 1000),
    enfoque: metas.enfoque ?? c.metas.enfoque,
  };
  const primeraVez = !c.perfil && !!perfil;
  if (perfil) c.perfil = perfil;
  await guardar(c);
  if (primeraVez) {
    await premiar(`metas:inicio:${hoy()}`, {
      tipo: "metas_comida",
      texto: "Configuraste tus metas",
    });
  }
  return c;
});
