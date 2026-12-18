import AsyncStorage from "@react-native-async-storage/async-storage";
import { esClaveSensible } from "../utils/legal.js";

// Reemplazo directo de AsyncStorage para los archivos de src/storage.
// Guarda en el dispositivo igual que antes y, si la clave es de las que se
// sincronizan, la marca como "pendiente de subir" a Neon. Así la app sigue
// funcionando sin internet y sube los cambios cuando puede.

// Claves que viajan entre dispositivos. Lo que NO está aquí se queda en el
// dispositivo a propósito: el entreno en curso, el caché del clima, los
// respaldos de migración y la fecha de limpieza de tareas.
export const CLAVES_SINCRONIZADAS = new Set([
  "perfil",
  "gastos",
  "gastos_presupuesto",
  "billetera",
  "enfoque_sesiones",
  "resumenes_semana",
  "alarmas",
  "actividades",
  "tareas",
  "mi_dia",
  "listas",
  "plan_mejora",
  "gym_plantillas",
  "gym_sesiones",
  "armario_prendas",
  "armario_favoritos",
  "armario_historial",
  "armario_valoraciones",
  "armario_ajustes",
  "bitacoras",
  "notas",
  "comida",
  "personaje",
]);

// Claves que se parten por año para que ninguna crezca sin límite (el
// servidor acepta como máximo 4 MB por envío). Ej: "actividades_2026".
const CLAVE_POR_ANIO = /^actividades_\d{4}$/;

// Datos sensibles (comida, bitácoras: ver src/utils/legal.js). Solo viajan
// a la nube si la persona dio esa autorización; si no, se quedan aquí. Lo
// fija la sesión con lo que dice el servidor (sesion.jsx → aplicarLegal).
let sensiblesPermitidos = false;

export function permitirSensibles(si) {
  sensiblesPermitidos = !!si;
}

/** ¿Esta clave es de la cuenta? (se exporta y se borra al cerrar sesión) */
function esDeCuenta(clave) {
  return CLAVES_SINCRONIZADAS.has(clave) || CLAVE_POR_ANIO.test(clave);
}

/** ¿Esta clave viaja entre dispositivos? */
export function esSincronizada(clave) {
  return esDeCuenta(clave) && (sensiblesPermitidos || !esClaveSensible(clave));
}

/** Todas las claves sincronizadas que hay ahora en el dispositivo. */
export async function clavesSincronizadasLocales() {
  const todas = await AsyncStorage.getAllKeys();
  // Todas las de la cuenta, también las sensibles que no viajan: así se
  // exportan y se borran al cerrar sesión igual que las demás
  return [...new Set([...CLAVES_SINCRONIZADAS, ...todas.filter(esDeCuenta)])];
}

// Claves de la cuenta que NO viajan a la nube pero que tampoco deben quedar
// en el teléfono al cerrar sesión (si no, la siguiente cuenta las vería).
// "cortes": selfies y pruebas del probador de cortes (fotos de la cara: nunca
// salen del teléfono, salvo el envío puntual a la IA).
export const CLAVES_LOCALES_DE_CUENTA = ["perfil_foto", "enfoque_en_curso", "cal_externos", "cortes"];
// Igual, pero por prefijo (claves con id): los eventos guardados de cada
// calendario de Google (storage/calendariosExternos.js).
// "respaldo_local_": copias de seguridad de datos de la cuenta (motor.js y
// sesion.jsx); no deben quedar para la siguiente persona que use el teléfono.
export const PREFIJOS_LOCALES_DE_CUENTA = ["cal_externo:", "respaldo_local_"];

const K_PENDIENTES = "__sync_pendientes";

// { clave: contador }. El contador sube en cada escritura: al terminar una
// subida solo se limpia la marca si nadie volvió a escribir mientras tanto.
let pendientes = null;
let alCambiar = () => {};

async function cargarPendientes() {
  if (!pendientes) {
    const raw = await AsyncStorage.getItem(K_PENDIENTES);
    pendientes = raw ? JSON.parse(raw) : {};
  }
  return pendientes;
}

async function marcar(claves) {
  const p = await cargarPendientes();
  let alguna = false;
  for (const k of claves) {
    if (!esSincronizada(k)) continue;
    p[k] = (p[k] ?? 0) + 1;
    alguna = true;
  }
  if (!alguna) return;
  await AsyncStorage.setItem(K_PENDIENTES, JSON.stringify(p));
  alCambiar();
}

/** El motor de sync se registra aquí para enterarse de cada escritura. */
export function escucharCambios(fn) {
  alCambiar = fn;
}

export async function leerPendientes() {
  return { ...(await cargarPendientes()) };
}

/** Quita las marcas que se subieron, salvo que hayan vuelto a cambiar. */
export async function limpiarPendientes(subidas) {
  const p = await cargarPendientes();
  for (const [k, contador] of Object.entries(subidas)) {
    if (p[k] === contador) delete p[k];
  }
  await AsyncStorage.setItem(K_PENDIENTES, JSON.stringify(p));
}

export async function marcarPendientes(claves) {
  await marcar(claves);
}

/** Quita estas claves de lo pendiente (ej: datos sensibles sin autorización). */
export async function quitarPendientes(claves) {
  const p = await cargarPendientes();
  for (const k of claves) delete p[k];
  await AsyncStorage.setItem(K_PENDIENTES, JSON.stringify(p));
}

export async function borrarPendientes() {
  pendientes = {};
  await AsyncStorage.removeItem(K_PENDIENTES);
}

// Otros interesados en cada escritura (ej: la racha, para rehacer avisos y
// widgets). A diferencia de `alCambiar`, aquí puede haber varios.
const oyentes = new Set();

/** Llama a `fn(clave)` después de cada escritura. Devuelve cómo dejar de escuchar. */
export function escucharEscrituras(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

function avisar(claves) {
  for (const fn of oyentes) {
    for (const k of claves) {
      try {
        fn(k);
      } catch (e) {
        console.log("Error en un oyente del almacén:", e);
      }
    }
  }
}

const almacen = {
  getItem: (k) => AsyncStorage.getItem(k),
  getAllKeys: () => AsyncStorage.getAllKeys(),
  multiGet: (claves) => AsyncStorage.multiGet(claves),
  async setItem(k, v) {
    await AsyncStorage.setItem(k, v);
    await marcar([k]);
    avisar([k]);
  },
  async removeItem(k) {
    await AsyncStorage.removeItem(k);
    await marcar([k]);
    avisar([k]);
  },
  async multiRemove(claves) {
    await AsyncStorage.multiRemove(claves);
    await marcar(claves);
    avisar(claves);
  },
};

export default almacen;
