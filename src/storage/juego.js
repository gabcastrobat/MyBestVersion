// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import {
  ARTICULOS,
  COMIDAS_CON_PREMIO,
  SALUD_MAX,
  calcularGanancia,
  limitarValor,
  logrosNuevos,
  restarSalud,
  sumarXp,
  usaValor,
} from "../juego/reglas";
import { crearCola } from "../utils/cola";
import { hoy } from "../utils/fechas";

// Estado del juego: nivel, XP, oro, salud, tienda y logros. Una sola clave
// ("juego") porque todo cambia junto: completar algo mueve XP, oro, contadores
// y logros a la vez.
//
// {
//   nivel, xp, oro, salud,
//   valores: { [refId]: número },        // "valor" de cada hábito (ver reglas.js)
//   ganancias: { "tipo:refId": { fecha, xp, oro, deltaValor } }, // de HOY, para deshacer
//   contadores: { total, tarea, habito, entreno, comida, agua, ayuno, ... },
//   rachaMax, logros: { [id]: ISO },
//   inventario: { protector },
//   recompensas: [{ id, nombre, costo }],  // las que crea el usuario
//   descanso: false,                       // pausa el daño (vacaciones, enfermedad)
//   ultimoCierre: "YYYY-MM-DD",            // último día ya evaluado
//   habitosVistos: { [id]: "YYYY-MM-DD" }, // desde cuándo se evalúa cada hábito
//   registro: [{ en, texto, xp?, oro?, salud? }], // últimos movimientos
// }

const enSerie = crearCola();
const KEY = "juego";
const MAX_REGISTRO = 40;

function estadoInicial() {
  return {
    nivel: 1,
    xp: 0,
    oro: 0,
    salud: SALUD_MAX,
    valores: {},
    ganancias: {},
    contadores: {},
    rachaMax: 0,
    logros: {},
    inventario: { protector: 0 },
    recompensas: [],
    descanso: false,
    ultimoCierre: null,
    habitosVistos: {},
    registro: [],
  };
}

export async function getJuego() {
  const data = await AsyncStorage.getItem(KEY);
  return data ? { ...estadoInicial(), ...JSON.parse(data) } : estadoInicial();
}

async function guardar(estado) {
  await AsyncStorage.setItem(KEY, JSON.stringify(estado));
}

// ─── Avisos para la interfaz (toasts de XP, subida de nivel, logros) ──────

const oyentes = new Set();

/** Se suscribe a los eventos del juego. Devuelve la función para salir. */
export function escucharJuego(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

function avisar(evento) {
  for (const fn of oyentes) {
    try {
      fn(evento);
    } catch {}
  }
}

// ─── Utilidades internas ───────────────────────────────────────────────────

function anotar(e, texto, extra = {}) {
  e.registro = [{ en: new Date().toISOString(), texto, ...extra }, ...(e.registro ?? [])].slice(
    0,
    MAX_REGISTRO,
  );
}

function contar(e, clave, n = 1) {
  e.contadores = { ...e.contadores, [clave]: Math.max(0, (e.contadores?.[clave] ?? 0) + n) };
}

// Las ganancias solo se pueden deshacer el mismo día: las viejas se olvidan
function limpiarGanancias(e) {
  const fecha = hoy();
  e.ganancias = Object.fromEntries(
    Object.entries(e.ganancias ?? {}).filter(([, g]) => g.fecha === fecha),
  );
}

function desbloquearLogros(e) {
  const nuevos = logrosNuevos(e);
  const ahora = new Date().toISOString();
  for (const l of nuevos) {
    e.logros = { ...e.logros, [l.id]: ahora };
    anotar(e, `Logro: ${l.titulo}`);
  }
  return nuevos;
}

/** Aplica XP/oro ya calculados. Devuelve el evento para la interfaz. */
function aplicarGanancia(e, { xp, oro, texto, critico = false }) {
  const antes = e.nivel;
  const r = sumarXp(e, xp);
  e.nivel = r.nivel;
  e.xp = r.xp;
  e.salud = r.salud;
  e.oro = Math.round((e.oro + oro) * 100) / 100;
  if (oro > 0) contar(e, "oroGanado", oro);
  anotar(e, texto, { xp, oro });
  const logros = desbloquearLogros(e);
  return {
    tipo: "ganancia",
    texto,
    xp,
    oro,
    critico,
    subioNivel: e.nivel > antes ? e.nivel : null,
    logros,
  };
}

// ─── Completar / deshacer (lo llama storage/actividades.js) ────────────────

/**
 * Premia una actividad completada. `item` = { id, nombre, prioridad?, marca?,
 * ancla?, racha? }. Si ya se premió hoy (mismo tipo e id), no hace nada.
 */
export const premiar = enSerie(async (tipo, item) => {
  const e = await getJuego();
  limpiarGanancias(e);
  const clave = `${tipo}:${item.id}`;
  if (e.ganancias[clave]) return null;

  contar(e, tipo);
  contar(e, "total");
  if (item.racha && item.racha > (e.rachaMax ?? 0)) e.rachaMax = item.racha;

  // Comer más veces no da más XP: solo las primeras del día
  if (tipo === "comida") {
    const deHoy = Object.keys(e.ganancias).filter((k) => k.startsWith("comida:")).length;
    if (deHoy >= COMIDAS_CON_PREMIO) {
      e.ganancias[clave] = { fecha: hoy(), xp: 0, oro: 0, deltaValor: 0 };
      const logros = desbloquearLogros(e);
      await guardar(e);
      if (logros.length) avisar({ tipo: "ganancia", texto: item.nombre, xp: 0, oro: 0, logros });
      return null;
    }
  }

  const valor = usaValor(tipo) ? (e.valores[item.id] ?? 0) : 0;
  const g = calcularGanancia({ tipo, item, valor, racha: item.racha ?? 0 });
  if (g.deltaValor) e.valores = { ...e.valores, [item.id]: limitarValor(valor + g.deltaValor) };
  e.ganancias[clave] = { fecha: hoy(), xp: g.xp, oro: g.oro, deltaValor: g.deltaValor };

  const evento = aplicarGanancia(e, { xp: g.xp, oro: g.oro, texto: item.nombre, critico: g.critico });
  await guardar(e);
  avisar(evento);
  return evento;
});

/** Deshace lo ganado HOY por una actividad (al desmarcarla). */
export const revertir = enSerie(async (tipo, refId) => {
  const e = await getJuego();
  limpiarGanancias(e);
  const clave = `${tipo}:${refId}`;
  const g = e.ganancias[clave];
  if (!g) return;

  const r = sumarXp(e, -g.xp);
  e.nivel = r.nivel;
  e.xp = r.xp;
  e.oro = Math.max(0, Math.round((e.oro - g.oro) * 100) / 100);
  if (g.deltaValor) {
    e.valores = { ...e.valores, [refId]: limitarValor((e.valores[refId] ?? 0) - g.deltaValor) };
  }
  contar(e, tipo, -1);
  contar(e, "total", -1);
  contar(e, "oroGanado", -g.oro);
  delete e.ganancias[clave];
  anotar(e, "Deshecho", { xp: -g.xp, oro: -g.oro });
  await guardar(e);
  avisar({ tipo: "revertido", xp: -g.xp, oro: -g.oro });
});

// ─── Cierre del día (lo llama juego/cierre.js) ─────────────────────────────

/**
 * Aplica el resultado del cierre: daños por hábitos fallados y bonus.
 * `danios` = [{ id, nombre, danio, deltaValor }], `bonus` = [{ tipo, item }]
 * Marca `ultimoCierre` aunque no haya nada que aplicar.
 */
export const aplicarCierre = enSerie(async ({ fecha, danios = [], bonus = [], vistos = {} }) => {
  const e = await getJuego();
  e.habitosVistos = { ...e.habitosVistos, ...vistos };
  e.ultimoCierre = fecha;
  const eventos = [];

  // Los hábitos fallados bajan su valor aunque haya descanso o protector:
  // así el siguiente "hecho" vale más (te anima a retomarlo).
  for (const d of danios) {
    e.valores = { ...e.valores, [d.id]: limitarValor((e.valores[d.id] ?? 0) + d.deltaValor) };
  }

  const total = danios.reduce((s, d) => s + d.danio, 0);
  if (total > 0) {
    if (e.descanso) {
      anotar(e, "Modo descanso: sin daño");
    } else if ((e.inventario?.protector ?? 0) > 0) {
      e.inventario = { ...e.inventario, protector: e.inventario.protector - 1 };
      anotar(e, `El protector absorbió ${total} de daño`);
      eventos.push({ tipo: "protegido", danio: total });
    } else {
      // Un mismo hábito puede fallar varios días: se nombra una sola vez
      const nombres = [...new Set(danios.map((d) => d.nombre))];
      const r = restarSalud(e, total);
      Object.assign(e, { nivel: r.nivel, xp: r.xp, oro: r.oro, salud: r.salud });
      anotar(e, `Pendientes: ${nombres.join(", ")}`.slice(0, 80), { salud: -total });
      if (r.desmayo) {
        contar(e, "desmayos");
        anotar(e, "Te desmayaste: bajas un nivel y pierdes el oro");
        eventos.push({ tipo: "desmayo", nivel: e.nivel });
      } else {
        eventos.push({ tipo: "danio", danio: total, habitos: nombres });
      }
    }
  }

  for (const b of bonus) {
    contar(e, b.tipo);
    contar(e, "total");
    const g = calcularGanancia({ tipo: b.tipo, item: b.item });
    eventos.push(aplicarGanancia(e, { xp: g.xp, oro: g.oro, texto: b.item.nombre, critico: g.critico }));
  }

  const logros = desbloquearLogros(e);
  if (logros.length) eventos.push({ tipo: "ganancia", xp: 0, oro: 0, logros });
  await guardar(e);
  eventos.forEach(avisar);
  return e;
});

// ─── Tienda y recompensas ──────────────────────────────────────────────────

function cobrar(e, costo) {
  if (e.oro < costo) {
    throw new Error(`Te faltan ${Math.ceil(costo - e.oro)} de oro.`);
  }
  e.oro = Math.round((e.oro - costo) * 100) / 100;
}

export const comprarArticulo = enSerie(async (id) => {
  const a = ARTICULOS[id];
  if (!a) throw new Error("Ese artículo no existe.");
  const e = await getJuego();
  if (id === "pocion" && e.salud >= SALUD_MAX) throw new Error("Ya tienes la salud llena.");
  cobrar(e, a.costo);
  if (id === "pocion") e.salud = Math.min(SALUD_MAX, e.salud + 15);
  if (id === "protector") {
    e.inventario = { ...e.inventario, protector: (e.inventario?.protector ?? 0) + 1 };
  }
  anotar(e, `Compraste: ${a.nombre}`, { oro: -a.costo });
  await guardar(e);
  return e;
});

/** Canjea una recompensa propia (ej: "1 capítulo de serie", 20 de oro). */
export const canjearRecompensa = enSerie(async (id) => {
  const e = await getJuego();
  const r = e.recompensas.find((x) => x.id === id);
  if (!r) throw new Error("Esa recompensa ya no existe.");
  cobrar(e, r.costo);
  anotar(e, `Te diste: ${r.nombre}`, { oro: -r.costo });
  await guardar(e);
  return e;
});

export const crearRecompensa = enSerie(async ({ nombre, costo }) => {
  const n = nombre?.trim();
  const c = Math.round(Number(costo));
  if (!n) throw new Error("Ponle un nombre a la recompensa.");
  if (!Number.isFinite(c) || c < 1 || c > 9999) throw new Error("El costo va de 1 a 9999 de oro.");
  const e = await getJuego();
  e.recompensas = [
    ...e.recompensas,
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, nombre: n, costo: c },
  ];
  await guardar(e);
  return e;
});

export const eliminarRecompensa = enSerie(async (id) => {
  const e = await getJuego();
  e.recompensas = e.recompensas.filter((r) => r.id !== id);
  await guardar(e);
  return e;
});

export const cambiarDescanso = enSerie(async (activo) => {
  const e = await getJuego();
  e.descanso = !!activo;
  anotar(e, activo ? "Entraste en modo descanso" : "Saliste del modo descanso");
  await guardar(e);
  return e;
});
