// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { AREAS, MAX_ANCLAS, PLAN_INICIAL } from "../constants/planMejora";
import { tocaElDia } from "../juego/reglas";
import {
  diaAnterior,
  diasDeLaSemana,
  diaSemana,
  hoy,
  inicioSemana,
  sumarDias,
} from "../utils/fechas";
import {
  getActividades,
  quitarActividadDeHoy,
  registrarActividad,
} from "./actividades";
import { crearCola } from "../utils/cola";
import { premiar, quitarPremio } from "./personaje";

// Todas las escrituras de este archivo pasan por la misma cola: así dos
// cambios casi simultáneos no se pisan (ver utils/cola.js).
const enSerie = crearCola();

// Plan de mejora + hábitos: todo se guarda en UNA sola clave porque las partes
// dependen entre sí (promover algo de la cola crea un hábito y lo saca de la
// cola). Guardarlo junto evita que una mitad se guarde y la otra no.
//
// Un HÁBITO unifica lo que antes eran dos cosas: las "rutinas" (hora y
// recordatorio diario) y los "hábitos ancla" (versión mínima, meta semanal,
// máximo 3). Forma del objeto:
// {
//   version: 2,
//   rutinasMigradas: true,
//   victorias: [{ id, nombre, hecha }],                       // se hacen 1 vez
//   habitos: [{
//     id, nombre,
//     categoria,                      // clave de CATEGORIAS
//     hora: "7:30 PM" | null,         // con hora → recordatorio diario
//     minimo: "5 minutos" | null,     // con mínimo → botón "Versión mínima"
//     metaSemanal,                    // 1-7
//     diasProgramados: [1, 3, 5] | null, // días fijos (0 = domingo); con días,
//                                     // metaSemanal = cuántos son
//     ancla: true | false,            // solo las ancla cuentan para el tope de 3
//     estado: "activo" | "automatico",
//     dias: { "2026-11-14": "completo" | "minimo" },          // historial
//   }],
//   cola: [{ id, nombre, area }],                             // en espera
//   revisiones: [{ semana: "2026-11-09", nota, resumen, guardadaEn }],
// }
//
// Marcar un hábito escribe SIEMPRE en `dias[fecha]`: no hay estado "completada"
// que reiniciar cada día, la fecha misma hace de reinicio.

const KEY = "plan_mejora";
const VERSION = 2;

function nuevoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// Primera vez: arma el plan a partir de PLAN_INICIAL, poniéndole ids.
// `rutinasMigradas: false` para que también entre por la migración.
function planInicial() {
  return {
    version: VERSION,
    rutinasMigradas: false,
    victorias: PLAN_INICIAL.victorias.map((v) => ({ ...v, id: nuevoId() })),
    habitos: PLAN_INICIAL.habitos.map((h) => ({
      ...h,
      id: nuevoId(),
      estado: "activo",
      dias: {},
    })),
    cola: PLAN_INICIAL.cola.map((c) => ({ ...c, id: nuevoId() })),
    revisiones: [],
  };
}

// Deja un hábito con todos los campos del modelo unificado.
// Es idempotente: se puede aplicar a un hábito ya migrado.
function normalizarHabito(h) {
  const { area, ...resto } = h;
  return {
    ...resto,
    categoria: h.categoria ?? area ?? "General",
    hora: h.hora ?? null,
    minimo: h.minimo ?? null,
    metaSemanal: h.metaSemanal ?? 7,
    diasProgramados: h.diasProgramados ?? null,
    ancla: h.ancla ?? true, // los hábitos del plan viejo eran todos ancla
    estado: h.estado ?? "activo",
    dias: h.dias ?? {},
  };
}

// ─── Migración (plan viejo + rutinas → modelo unificado) ───────────────────
//
// 1. Guarda copias de seguridad de lo que había (claves *_backup_v1).
// 2. Convierte los hábitos del plan viejo (area → categoria, ancla: true).
// 3. Convierte cada rutina en un hábito con el MISMO id (así su recordatorio
//    programado sigue valiendo) y reconstruye su `dias` desde el historial
//    de actividades, para no perder rachas.
// Las claves viejas ("rutinas", etc.) NO se borran: quedan como respaldo.
let migracionEnCurso = null;

async function migrar(plan, datosOriginales) {
  if (datosOriginales) {
    await AsyncStorage.setItem("plan_mejora_backup_v1", datosOriginales);
  }
  const rutinasRaw = await AsyncStorage.getItem("rutinas");
  if (rutinasRaw) await AsyncStorage.setItem("rutinas_backup_v1", rutinasRaw);
  const rutinas = rutinasRaw ? JSON.parse(rutinasRaw) : [];

  // refId de la rutina → { "2026-11-06": "completo", ... }
  const diasPorRutina = {};
  for (const a of await getActividades()) {
    if (a.tipo !== "rutina") continue;
    (diasPorRutina[a.refId] ??= {})[a.fecha] = "completo";
  }

  const habitos = plan.habitos.map(normalizarHabito);
  for (const r of rutinas) {
    if (habitos.some((h) => h.id === r.id)) continue;
    habitos.push({
      id: r.id,
      nombre: r.nombre,
      categoria: r.categoria || "General",
      hora: r.hora || null,
      minimo: null,
      metaSemanal: 7,
      ancla: false,
      estado: "activo",
      dias: diasPorRutina[r.id] ?? {},
    });
  }

  const migrado = { ...plan, version: VERSION, rutinasMigradas: true, habitos };
  await guardar(migrado);
  return migrado;
}

export async function getPlan() {
  const data = await AsyncStorage.getItem(KEY);
  const plan = data ? JSON.parse(data) : planInicial();
  if (plan.rutinasMigradas) return plan;

  // Varias pantallas pueden pedir el plan a la vez en el primer arranque:
  // todas esperan la MISMA migración para no duplicar las rutinas.
  if (!migracionEnCurso) {
    migracionEnCurso = migrar(plan, data).finally(() => {
      migracionEnCurso = null;
    });
  }
  return migracionEnCurso;
}

async function guardar(plan) {
  await AsyncStorage.setItem(KEY, JSON.stringify(plan));
}

// ─── Cálculos (funciones puras: no tocan AsyncStorage) ──────────────────────

// Cuántos días de esta semana (lunes-domingo) marcaste el hábito
export function diasEstaSemana(habito) {
  return diasDeLaSemana().filter((f) => habito.dias[f]).length;
}

// Días fijos limpios: enteros 0-6, sin repetir y en orden. [] → null
export function limpiarDiasProgramados(dias) {
  if (!Array.isArray(dias)) return null;
  const limpios = [...new Set(dias.map(Number))]
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b);
  // Ninguno o los 7 = sin días fijos (los 7 es simplemente "diario")
  return limpios.length > 0 && limpios.length < 7 ? limpios : null;
}

// ¿Cómo se mide la racha de este hábito?
// - "dias": diario o con días fijos → ocasiones seguidas cumplidas
// - "semanas": "N veces por semana" sin días fijos → semanas seguidas
//   en las que llegaste a la meta (un día suelto sin hacerlo no la rompe)
export function unidadRacha(habito) {
  if (habito.diasProgramados?.length) return "dias";
  return (habito.metaSemanal ?? 7) >= 7 ? "dias" : "semanas";
}

// ¿Este día cuenta para la racha? Diario: todos. Días fijos: solo esos.
function cuentaParaRacha(habito, fecha) {
  if (!habito.diasProgramados?.length) return true;
  return habito.diasProgramados.includes(diaSemana(fecha));
}

// Racha del hábito, en la unidad de unidadRacha(). Si hoy (o esta semana)
// todavía no lo cumples, cuenta desde antes: la racha no se rompe hasta que
// se acaba el día (o la semana). Los días que no tocan se saltan.
export function racha(habito) {
  if (unidadRacha(habito) === "semanas") return rachaSemanas(habito);
  const hoyStr = hoy();
  let fecha = hoyStr;
  let total = 0;
  // Máximo ~2 años hacia atrás, por si acaso
  for (let i = 0; i < 800; i++) {
    if (cuentaParaRacha(habito, fecha) || habito.dias[fecha]) {
      if (habito.dias[fecha]) total++;
      else if (fecha !== hoyStr) break; // tocaba y no se hizo: se cortó
    }
    fecha = diaAnterior(fecha);
  }
  return total;
}

// Semanas seguidas (lunes a domingo) llegando a la meta semanal
function rachaSemanas(habito) {
  const meta = habito.metaSemanal ?? 7;
  const cumplida = (lunes) =>
    [0, 1, 2, 3, 4, 5, 6].filter((i) => habito.dias[sumarDias(lunes, i)])
      .length >= meta;
  let lunes = inicioSemana();
  let total = 0;
  // La semana actual suma si ya llegaste; si no, todavía no rompe nada
  if (cumplida(lunes)) total++;
  for (let i = 0; i < 120; i++) {
    lunes = sumarDias(lunes, -7);
    if (!cumplida(lunes)) break;
    total++;
  }
  return total;
}

// Los últimos 7 días (de hace 6 días a hoy) para el mini mapa del hábito:
// [{ fecha, marca: "completo" | "minimo" | null, toca: boolean }]
export function ultimos7Dias(habito) {
  return [6, 5, 4, 3, 2, 1, 0].map((n) => {
    const fecha = sumarDias(hoy(), -n);
    return {
      fecha,
      marca: habito.dias[fecha] ?? null,
      toca: cuentaParaRacha(habito, fecha),
    };
  });
}

// Veces que se marcó en toda su historia
export function totalDias(habito) {
  return Object.keys(habito.dias).length;
}

// Hábitos ancla que ocupan uno de los cupos
export function anclasActivas(plan) {
  return plan.habitos.filter((h) => h.ancla && h.estado === "activo");
}

// ¿El hábito se muestra hoy? Los de días fijos, solo sus días (o si ya lo
// marcaste hoy igual). Los diarios y los "N veces por semana", siempre.
function seMuestraHoy(h) {
  if (h.estado !== "activo") return false;
  if (!h.diasProgramados?.length) return true;
  return tocaElDia(h, hoy()) || !!h.dias[hoy()];
}

// Hábitos de hoy (activos, ancla o no). Los "automáticos" ya no se muestran
// en el día a día.
export function habitosDeHoy(plan) {
  return plan.habitos.filter(seMuestraHoy);
}

// Hábitos activos con días fijos que HOY no tocan (se pueden adelantar)
export function habitosDeOtroDia(plan) {
  return plan.habitos.filter((h) => h.estado === "activo" && !seMuestraHoy(h));
}

// Todos los hábitos activos (los de hoy y los de otros días)
export function habitosActivos(plan) {
  return plan.habitos.filter((h) => h.estado === "activo");
}

// Hábitos que ya te salen solos
export function habitosAutomaticos(plan) {
  return plan.habitos.filter((h) => h.estado === "automatico");
}

// Historial reciente agrupado por día, más reciente primero:
// [{ fecha: "2026-11-14", items: [{ id, nombre, marca }] }]
export function historialPorDia(plan, dias = 30) {
  const salida = [];
  let fecha = hoy();
  for (let i = 0; i < dias; i++) {
    const items = plan.habitos
      .filter((h) => h.dias[fecha])
      .map((h) => ({ id: h.id, nombre: h.nombre, marca: h.dias[fecha] }));
    if (items.length > 0) salida.push({ fecha, items });
    fecha = diaAnterior(fecha);
  }
  return salida;
}

// ─── Hábitos ────────────────────────────────────────────────────────────────

// Marca el hábito HOY. tipo = "completo" | "minimo".
// Si ya estaba marcado con ese mismo tipo, lo desmarca (como un toggle).
export const marcarHabitoHoy = enSerie(async (id, tipo) => {
  const plan = await getPlan();
  const fecha = hoy();
  const habito = plan.habitos.find((h) => h.id === id);
  if (!habito) return plan;

  const desmarcar = habito.dias[fecha] === tipo;
  const dias = { ...habito.dias };
  if (desmarcar) delete dias[fecha];
  else dias[fecha] = tipo;

  const actualizado = { ...habito, dias };
  plan.habitos = plan.habitos.map((h) => (h.id === id ? actualizado : h));
  await guardar(plan);

  // Queda en el historial y sale en el Calendario
  const item = { id, nombre: habito.nombre, categoria: habito.categoria };
  if (desmarcar) await quitarActividadDeHoy("habito", id);
  else await registrarActividad("habito", item);

  // Juego: XP y oro (con bono por racha). Si cambia de "mínimo" a "completo"
  // primero se quita el premio anterior y luego se da el nuevo.
  const clave = `habito:${id}:${fecha}`;
  if (habito.dias[fecha]) await quitarPremio(clave, habito.nombre);
  if (!desmarcar) {
    await premiar(clave, {
      tipo: tipo === "minimo" ? "habito_minimo" : "habito_completo",
      texto: `${habito.nombre}${tipo === "minimo" ? " (mínimo)" : ""}`,
      contador: "habitos",
      racha: racha(actualizado),
    });
  }

  return plan;
});

// Crea un hábito normal (no ancla). `datos` = { nombre, categoria?, hora?,
// minimo?, metaSemanal?, diasProgramados? }. Con `hora` el hook programa el
// recordatorio. Con días fijos, la meta semanal es cuántos días son.
export const crearHabito = enSerie(async (datos) => {
  const nombre = datos.nombre?.trim();
  if (!nombre) throw new Error("El nombre del hábito no puede estar vacío");
  const plan = await getPlan();
  const diasProgramados = limpiarDiasProgramados(datos.diasProgramados);
  plan.habitos.push({
    id: nuevoId(),
    nombre,
    categoria: datos.categoria || "General",
    hora: datos.hora || null,
    minimo: datos.minimo?.trim() || null,
    metaSemanal: diasProgramados?.length ?? (datos.metaSemanal || 7),
    diasProgramados,
    ancla: false,
    estado: "activo",
    dias: {},
  });
  await guardar(plan);
  return plan;
});

// Edita nombre, categoría, hora, mínimo, meta semanal y días fijos. No toca
// el historial. `hora: null` / `minimo: ""` / `diasProgramados: null` los quitan.
export const actualizarHabito = enSerie(async (id, cambios) => {
  const nombre = cambios.nombre?.trim();
  if (cambios.nombre !== undefined && !nombre) {
    throw new Error("El nombre del hábito no puede estar vacío");
  }
  const plan = await getPlan();
  plan.habitos = plan.habitos.map((h) =>
    h.id === id
      ? {
          ...h,
          ...(nombre !== undefined && { nombre }),
          ...(cambios.categoria && { categoria: cambios.categoria }),
          ...("hora" in cambios && { hora: cambios.hora || null }),
          ...("minimo" in cambios && { minimo: cambios.minimo?.trim() || null }),
          ...(cambios.metaSemanal && { metaSemanal: cambios.metaSemanal }),
          ...("diasProgramados" in cambios &&
            conDias(limpiarDiasProgramados(cambios.diasProgramados))),
        }
      : h,
  );
  await guardar(plan);
  return plan;
});

// Con días fijos la meta semanal es cuántos días son
function conDias(diasProgramados) {
  return diasProgramados
    ? { diasProgramados, metaSemanal: diasProgramados.length }
    : { diasProgramados: null };
}

export const eliminarHabito = enSerie(async (id) => {
  const plan = await getPlan();
  plan.habitos = plan.habitos.filter((h) => h.id !== id);
  await guardar(plan);
  return plan;
});

// "Ya me sale solo": deja de ocupar uno de los 3 cupos de ancla
export const marcarAutomatico = enSerie(async (id) => {
  const plan = await getPlan();
  plan.habitos = plan.habitos.map((h) =>
    h.id === id ? { ...h, estado: "automatico" } : h,
  );
  await guardar(plan);
  return plan;
});

// Convierte un hábito normal en ancla. Lanza error si ya hay MAX_ANCLAS.
// Las ancla necesitan versión mínima: si no tenía, se le pone una por defecto.
export const hacerAncla = enSerie(async (id) => {
  const plan = await getPlan();
  if (anclasActivas(plan).length >= MAX_ANCLAS) {
    throw new Error(
      `Ya tienes ${MAX_ANCLAS} hábitos ancla. Vuelve uno automático primero.`,
    );
  }
  plan.habitos = plan.habitos.map((h) =>
    h.id === id
      ? {
          ...h,
          ancla: true,
          estado: "activo",
          minimo: h.minimo || "La versión más pequeña posible",
        }
      : h,
  );
  await guardar(plan);
  return plan;
});

// Deja de ser ancla (libera el cupo) pero sigue como hábito normal
export const quitarAncla = enSerie(async (id) => {
  const plan = await getPlan();
  plan.habitos = plan.habitos.map((h) =>
    h.id === id ? { ...h, ancla: false, estado: "activo" } : h,
  );
  await guardar(plan);
  return plan;
});

// Saca un hábito y lo devuelve al final de la cola.
// La cola solo conoce las 5 áreas: si la categoría no es un área, va a "Atención".
export const devolverACola = enSerie(async (id) => {
  const plan = await getPlan();
  const habito = plan.habitos.find((h) => h.id === id);
  if (!habito) return plan;
  plan.habitos = plan.habitos.filter((h) => h.id !== id);
  plan.cola.push({
    id: nuevoId(),
    nombre: habito.nombre,
    area: AREAS[habito.categoria] ? habito.categoria : "Atención",
  });
  await guardar(plan);
  return plan;
});

// Convierte una meta de la cola en hábito ancla.
// Lanza un error si ya hay MAX_ANCLAS activos: esa es la regla de oro.
export const promoverAAncla = enSerie(async (colaId, { minimo, metaSemanal, diasProgramados }) => {
  const plan = await getPlan();
  if (anclasActivas(plan).length >= MAX_ANCLAS) {
    throw new Error(
      `Ya tienes ${MAX_ANCLAS} hábitos ancla. Vuelve uno automático primero.`,
    );
  }
  const meta = plan.cola.find((c) => c.id === colaId);
  if (!meta) return plan;

  plan.cola = plan.cola.filter((c) => c.id !== colaId);
  plan.habitos.push({
    id: nuevoId(),
    nombre: meta.nombre,
    categoria: meta.area,
    hora: null,
    minimo: minimo.trim() || "La versión más pequeña posible",
    metaSemanal,
    ...conDias(limpiarDiasProgramados(diasProgramados)),
    ancla: true,
    estado: "activo",
    dias: {},
  });
  await guardar(plan);
  return plan;
});

// ─── Cola y victorias rápidas ───────────────────────────────────────────────

export const agregarACola = enSerie(async (nombre, area) => {
  const plan = await getPlan();
  plan.cola.push({ id: nuevoId(), nombre: nombre.trim(), area });
  await guardar(plan);
  return plan;
});

export const quitarDeCola = enSerie(async (id) => {
  const plan = await getPlan();
  plan.cola = plan.cola.filter((c) => c.id !== id);
  await guardar(plan);
  return plan;
});

export const agregarVictoria = enSerie(async (nombre) => {
  const plan = await getPlan();
  plan.victorias.push({ id: nuevoId(), nombre: nombre.trim(), hecha: false });
  await guardar(plan);
  return plan;
});

// Tachar una victoria da XP (con tope diario, ver TOPE_DIARIO). La clave
// lleva el día en que se tachó: destacharla quita justo ese premio.
export const toggleVictoria = enSerie(async (id) => {
  const plan = await getPlan();
  const antes = plan.victorias.find((v) => v.id === id);
  if (!antes) return plan;
  const hecha = !antes.hecha;
  const actualizada = { ...antes, hecha, hechaEn: hecha ? hoy() : null };
  plan.victorias = plan.victorias.map((v) => (v.id === id ? actualizada : v));
  await guardar(plan);

  if (hecha) {
    await premiar(`victoria:${id}:${actualizada.hechaEn}`, {
      tipo: "victoria",
      texto: `Victoria: ${antes.nombre}`,
      contador: "victorias",
    });
  } else if (antes.hechaEn) {
    await quitarPremio(`victoria:${id}:${antes.hechaEn}`, antes.nombre);
  }
  return plan;
});

export const eliminarVictoria = enSerie(async (id) => {
  const plan = await getPlan();
  plan.victorias = plan.victorias.filter((v) => v.id !== id);
  await guardar(plan);
  return plan;
});

// ─── Revisión del domingo ───────────────────────────────────────────────────

// Guarda (o reemplaza) la revisión de la semana actual, con una "foto"
// de cómo te fue en cada hábito ancla activo.
export const guardarRevision = enSerie(async (nota) => {
  const plan = await getPlan();
  const semana = inicioSemana();
  const resumen = anclasActivas(plan).map((h) => ({
    nombre: h.nombre,
    dias: diasEstaSemana(h),
    meta: h.metaSemanal,
  }));
  const revision = {
    semana,
    nota: nota.trim(),
    resumen,
    guardadaEn: new Date().toISOString(),
  };
  plan.revisiones = [
    revision,
    ...plan.revisiones.filter((r) => r.semana !== semana),
  ];
  await guardar(plan);
  return plan;
});
