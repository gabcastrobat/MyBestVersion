import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  borrarPendientes,
  CLAVES_LOCALES_DE_CUENTA,
  clavesSincronizadasLocales,
  esSincronizada,
  escucharCambios,
  leerPendientes,
  limpiarPendientes,
  marcarPendientes,
  PREFIJOS_LOCALES_DE_CUENTA,
} from "./almacen";
import { ESPERA_LARGA_MS, llamar } from "./api";
import { borrarTodosLosArchivos } from "../cortes/guardado";

// Motor de sincronización con Neon.
//
// Regla simple: cada clave (gastos, alarmas, ...) viaja completa. Gana la
// última escritura que llega al servidor. Si este dispositivo tiene un cambio
// sin subir, NO se pisa con lo que baja: primero se sube y listo.

const K_CURSOR = "__sync_version"; // última versión del servidor ya aplicada
const K_USUARIO = "__sync_usuario"; // dueño de los datos guardados aquí
const LOTE = 50; // claves por envío
// Bytes por envío: el servidor acepta hasta 4 MB. Una clave grande viaja sola.
const MAX_BYTES_LOTE = 3_500_000;
const MAX_BYTES_SERVIDOR = 4 * 1024 * 1024;
const ESPERA_SUBIDA_MS = 2000;

let token = null;
let usuarioId = null;
let alBajar = () => {};
let alExpirar = () => {};
let alFaltaAutorizacion = () => {};
// Se entera del resultado de CADA sincronización, también de las automáticas
// (al abrir la app, al volver a ella y después de cada cambio), para que la
// pantalla muestre la hora y los avisos aunque nadie haya tocado el botón.
let alTerminar = () => {};
let enCurso = null;
let otraVez = false;
let temporizador = null;
// Versiones que este dispositivo acaba de subir: al bajarlas de vuelta no
// cuentan como cambio (evita recargar pantallas por nada).
const subidasPropias = {};

escucharCambios(() => {
  if (!token) return;
  clearTimeout(temporizador);
  temporizador = setTimeout(sincronizar, ESPERA_SUBIDA_MS);
});

export function configurarSync(opciones) {
  token = opciones.token;
  usuarioId = opciones.usuarioId;
  alBajar = opciones.alBajar ?? (() => {});
  alExpirar = opciones.alExpirar ?? (() => {});
  alFaltaAutorizacion = opciones.alFaltaAutorizacion ?? (() => {});
  alTerminar = opciones.alTerminar ?? (() => {});
}

/** ¿Hay una sesión configurada en este proceso? (ver widgets/acciones.js) */
export function syncActivo() {
  return !!token;
}

export function detenerSync() {
  token = null;
  usuarioId = null;
  clearTimeout(temporizador);
}

function parsear(raw) {
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

// Ya en la nube, el servidor las pasa a Google Calendar (si la cuenta lo
// conectó; si no, responde enseguida). Se juntan los cambios seguidos.
let esperaGoogle = null;
function llevarTareasAGoogle() {
  clearTimeout(esperaGoogle);
  const t = token;
  esperaGoogle = setTimeout(() => {
    (async () => {
      // Hasta 4 vueltas si quedaron muchas pendientes (40 por vuelta)
      for (let i = 0; i < 4; i++) {
        const r = await llamar("/google/tareas", { metodo: "POST", token: t, espera: ESPERA_LARGA_MS });
        if (r?.error) console.log("Google Calendar:", r.error);
        if (!r?.conectado || r.error || !r.faltan) break;
      }
    })().catch((e) => console.log("Google Calendar:", e?.message));
  }, 3000);
}

/**
 * Sube lo pendiente en lotes que no pasan de MAX_BYTES_LOTE. Devuelve las
 * claves que no se pueden subir por ser más grandes de lo que acepta el
 * servidor (se quedan pendientes y en el teléfono; no se pierden).
 */
async function subir() {
  const pendientes = await leerPendientes();
  // Una marca vieja de un dato sensible sin autorización no sube (y el
  // servidor tampoco lo guardaría)
  const valores = await AsyncStorage.multiGet(Object.keys(pendientes).filter(esSincronizada));
  const muyGrandes = [];
  let lote = [];
  let bytes = 0;

  const enviar = async () => {
    if (lote.length === 0) return;
    const conTareas = lote.some(({ clave }) => clave === "tareas");
    const { versiones } = await llamar("/sync", {
      metodo: "POST",
      token,
      cuerpo: { cambios: lote.map(({ clave, valor }) => ({ clave, valor })) },
      // Un lote puede pesar hasta 3,5 MB
      espera: ESPERA_LARGA_MS,
    });
    Object.assign(subidasPropias, versiones);
    await limpiarPendientes(
      Object.fromEntries(lote.map(({ clave }) => [clave, pendientes[clave]])),
    );
    lote = [];
    bytes = 0;
    if (conTareas) llevarTareasAGoogle();
  };

  for (const [clave, raw] of valores) {
    // Tamaño aproximado de lo que viaja (el JSON guardado + la clave)
    const tam = (raw?.length ?? 4) + clave.length + 32;
    if (tam > MAX_BYTES_SERVIDOR) {
      muyGrandes.push(clave);
      continue;
    }
    if (lote.length >= LOTE || bytes + tam > MAX_BYTES_LOTE) await enviar();
    lote.push({ clave, valor: parsear(raw) });
    bytes += tam;
  }
  await enviar();
  if (muyGrandes.length) console.log("Sync: claves demasiado grandes:", muyGrandes);
  return muyGrandes;
}

/** Aplica lo que cambió en la nube. Devuelve las claves que cambiaron aquí. */
async function bajar({ desdeCero = false, respaldar = false } = {}) {
  const desde = desdeCero ? 0 : Number((await AsyncStorage.getItem(K_CURSOR)) ?? 0);
  const { cambios, version } = await llamar(`/sync?desde=${desde}`, { token });
  const pendientes = desdeCero ? {} : await leerPendientes();
  const cambiadas = [];

  for (const { clave, valor, version: v } of cambios) {
    if (!esSincronizada(clave) || pendientes[clave]) continue;
    if (subidasPropias[clave] === v) continue;
    const nuevo = valor == null ? null : JSON.stringify(valor);
    const actual = await AsyncStorage.getItem(clave);
    if (actual === nuevo) continue;
    // Primera vez en este dispositivo: lo que había aquí se guarda aparte
    if (respaldar && actual != null) await AsyncStorage.setItem(`respaldo_local_${clave}`, actual);
    if (nuevo == null) await AsyncStorage.removeItem(clave);
    else await AsyncStorage.setItem(clave, nuevo);
    cambiadas.push(clave);
  }
  await AsyncStorage.setItem(K_CURSOR, String(version));
  return { cambiadas, enLaNube: new Set(cambios.map((c) => c.clave)) };
}

/**
 * Sube lo pendiente y baja lo nuevo. Nunca lanza: devuelve { ok, error }.
 * Si ya hay una sincronización corriendo, se encadena otra al terminar.
 */
export function sincronizar() {
  if (!token) return Promise.resolve({ ok: false });
  if (enCurso) {
    otraVez = true;
    return enCurso;
  }
  enCurso = (async () => {
    const resultado = await sincronizarUnaVez();
    try {
      alTerminar(resultado);
    } catch (e) {
      console.log("Sync: error avisando el resultado:", e);
    }
    return resultado;
  })().finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/** Una vuelta completa de sincronización. Nunca lanza. */
async function sincronizarUnaVez() {
  try {
    const cambiadas = new Set(await prepararCuenta());
    let muyGrandes = [];
    do {
      otraVez = false;
      muyGrandes = await subir();
      (await bajar()).cambiadas.forEach((k) => cambiadas.add(k));
    } while (otraVez);
    if (cambiadas.size) alBajar([...cambiadas]);
    const aviso = muyGrandes.length
      ? `Algunos datos son demasiado grandes para subirlos (${muyGrandes.join(", ")}). Siguen guardados en este teléfono.`
      : null;
    return { ok: true, aviso };
  } catch (e) {
    if (e?.status === 401) alExpirar();
    // Falta aceptar la política (o cambió de versión): la app la pide
    else if (e?.status === 403 && e?.datos?.autorizacion) alFaltaAutorizacion(e.datos);
    else console.log("Sync:", e?.message);
    return { ok: false, error: e };
  }
}

/**
 * Primera vez de esta cuenta en el dispositivo: lo de la nube manda (lo local
 * distinto queda en `respaldo_local_*`) y lo que solo existe aquí se sube.
 * Corre al principio de cada sincronización hasta que sale bien, así un
 * inicio de sesión cortado (sin internet) se completa en el siguiente intento
 * y nunca se sube nada antes de haber bajado la nube. Devuelve las claves
 * que cambiaron aquí.
 */
async function prepararCuenta() {
  const previo = await AsyncStorage.getItem(K_USUARIO);
  if (!usuarioId || previo === usuarioId) return [];
  if (previo) await borrarDatosLocales();

  const { cambiadas, enLaNube } = await bajar({ desdeCero: true, respaldar: true });
  const locales = (await AsyncStorage.multiGet(await clavesSincronizadasLocales()))
    .filter(([k, v]) => v != null && !enLaNube.has(k))
    .map(([k]) => k);
  await borrarPendientes();
  await marcarPendientes(locales);
  await AsyncStorage.setItem(K_USUARIO, usuarioId);
  return cambiadas;
}

/** ¿Quedan cambios de este dispositivo sin subir? */
export async function hayPendientes() {
  return Object.keys(await leerPendientes()).length > 0;
}

/** Intenta subir lo pendiente; lanza si no se pudo. */
export async function subirTodo() {
  await prepararCuenta();
  await subir();
}

/** Borra del dispositivo los datos de la cuenta (siguen en la nube). */
export async function borrarDatosLocales() {
  const todas = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove([
    ...(await clavesSincronizadasLocales()),
    ...CLAVES_LOCALES_DE_CUENTA,
    ...todas.filter((k) => PREFIJOS_LOCALES_DE_CUENTA.some((p) => k.startsWith(p))),
    K_CURSOR,
    K_USUARIO,
  ]);
  await borrarPendientes();
  // Las selfies del probador de cortes son archivos, no claves
  borrarTodosLosArchivos();
}
