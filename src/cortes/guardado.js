import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// Lo que el probador de cortes guarda EN ESTE TELÉFONO (nunca se sincroniza:
// son fotos de tu cara). Clave "cortes" en AsyncStorage + archivos en
// documentos/cortes/. Al cerrar sesión se borra todo (sync/motor.js).
//
//   { foto: uri de la selfie, analisis: {...} | null,
//     pruebas: [{ id, corte, uri, fecha }] }   ← la más nueva primero
//
// En web no hay sistema de archivos: todo vive solo mientras la pestaña esté
// abierta (las imágenes en base64 no caben en el localStorage).

const K = "cortes";
const CARPETA = "cortes";
export const MAX_PRUEBAS = 24;
export const persiste = Platform.OS !== "web";

function cargarFs() {
  try {
    return require("expo-file-system");
  } catch {
    return null;
  }
}

function carpeta(fs) {
  const dir = new fs.Directory(fs.Paths.document, CARPETA);
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  return dir;
}

const VACIO = { foto: null, analisis: null, pruebas: [] };

export async function leer() {
  if (!persiste) return VACIO;
  try {
    const raw = await AsyncStorage.getItem(K);
    if (!raw) return VACIO;
    const d = JSON.parse(raw);
    return {
      foto: d.foto ?? null,
      analisis: d.analisis ?? null,
      pruebas: Array.isArray(d.pruebas) ? d.pruebas : [],
    };
  } catch {
    return VACIO;
  }
}

export async function escribir(estado) {
  if (!persiste) return;
  await AsyncStorage.setItem(K, JSON.stringify(estado));
}

/** Copia la selfie a documentos/cortes (la del picker vive en caché). */
export function guardarSelfie(uri) {
  const fs = cargarFs();
  if (!persiste || !fs) return uri;
  const destino = new fs.File(carpeta(fs), `selfie-${Date.now()}.jpg`);
  new fs.File(uri).copy(destino);
  return destino.uri;
}

/** Guarda la imagen generada (base64) y devuelve una uri para <Image>. */
export function guardarImagen(base64, mime, id) {
  const fs = cargarFs();
  if (!persiste || !fs) return `data:${mime};base64,${base64}`;
  const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : "png";
  const archivo = new fs.File(carpeta(fs), `${id}.${ext}`);
  archivo.create({ overwrite: true });
  archivo.write(base64, { encoding: "base64" });
  return archivo.uri;
}

export function borrarArchivo(uri) {
  try {
    if (!uri || !persiste || !uri.includes(`/${CARPETA}/`)) return;
    const fs = cargarFs();
    const f = fs && new fs.File(uri);
    if (f?.exists) f.delete();
  } catch {
    // Si no se puede borrar queda huérfana: no es grave
  }
}

/** Borra la carpeta entera (cerrar sesión o "borrar todo"). */
export function borrarTodosLosArchivos() {
  try {
    const fs = cargarFs();
    if (!persiste || !fs) return;
    const dir = new fs.Directory(fs.Paths.document, CARPETA);
    if (dir.exists) dir.delete();
  } catch (e) {
    console.log("No se pudieron borrar las fotos de cortes:", e?.message);
  }
}
