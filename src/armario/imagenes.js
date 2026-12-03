import { Platform } from "react-native";
import { coloresDominantes } from "./color";

// Fotos de prendas: se reducen, se guardan en el almacenamiento privado de la
// app (nunca salen del teléfono) y se les sacan los colores dominantes.
//
// expo-file-system y expo-image-manipulator son módulos nativos. Si el build
// de desarrollo instalado todavía no los trae (hay que recompilarlo), todo
// sigue funcionando: la foto se usa tal cual y el color se elige a mano.

function cargar(nombre) {
  try {
    if (nombre === "fs") return require("expo-file-system");
    if (nombre === "img") return require("expo-image-manipulator");
    if (nombre === "jpeg") return require("jpeg-js/lib/decoder");
  } catch {
    return null;
  }
  return null;
}

export function capacidades() {
  return {
    colorAutomatico: !!cargar("img"),
    fotosPersistentes: Platform.OS === "web" ? !!cargar("img") : !!cargar("fs"),
  };
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64ABytes(b64) {
  const limpio = b64.replace(/^data:[^,]+,/, "").replace(/[^A-Za-z0-9+/]/g, "");
  const bytes = new Uint8Array(Math.floor((limpio.length * 3) / 4));
  let j = 0;
  for (let i = 0; i < limpio.length; i += 4) {
    const a = B64.indexOf(limpio[i]);
    const b = B64.indexOf(limpio[i + 1]);
    const c = B64.indexOf(limpio[i + 2]);
    const d = B64.indexOf(limpio[i + 3]);
    bytes[j++] = (a << 2) | (b >> 4);
    if (c >= 0 && j < bytes.length) bytes[j++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0 && j < bytes.length) bytes[j++] = ((c & 3) << 6) | d;
  }
  return bytes.subarray(0, j);
}

async function reducir(uri, ancho, base64 = false) {
  const mod = cargar("img");
  if (!mod) return null;
  const ctx = mod.ImageManipulator.manipulate(uri).resize({ width: ancho });
  const imagen = await ctx.renderAsync();
  return imagen.saveAsync({
    base64,
    compress: 0.82,
    format: mod.SaveFormat.JPEG,
  });
}

/**
 * Colores dominantes de la foto, ignorando el fondo.
 * @returns {Promise<{hex: string, proporcion: number}[]>} [] si no se pudo
 */
export async function extraerColores(uri) {
  try {
    const jpeg = cargar("jpeg");
    const chica = await reducir(uri, 48, true);
    if (!chica?.base64 || !jpeg) return [];
    const img = jpeg(base64ABytes(chica.base64), {
      useTArray: true,
      formatAsRGBA: true,
    });
    return coloresDominantes(img.data, img.width, img.height, 4);
  } catch (e) {
    console.log("No se pudieron extraer colores:", e?.message);
    return [];
  }
}

/**
 * Copia la foto (reducida) a un lugar donde el sistema no la borre.
 * @param {string} carpeta  subcarpeta dentro de los documentos de la app
 */
export async function guardarFoto(uri, id, carpeta = "armario") {
  try {
    if (Platform.OS === "web") {
      const r = await reducir(uri, 480, true);
      return r?.base64 ? `data:image/jpeg;base64,${r.base64}` : uri;
    }
    const fs = cargar("fs");
    const r = await reducir(uri, 1000, false);
    const origen = r?.uri || uri;
    if (!fs) return origen;
    const dir = new fs.Directory(fs.Paths.document, carpeta);
    if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
    const destino = new fs.File(dir, `${id}-${Date.now()}.jpg`);
    new fs.File(origen).copy(destino);
    return destino.uri;
  } catch (e) {
    console.log("No se pudo guardar la foto:", e?.message);
    return uri;
  }
}

export function borrarFoto(uri, carpeta = "armario") {
  try {
    if (!uri || Platform.OS === "web" || !uri.includes(`/${carpeta}/`)) return;
    const fs = cargar("fs");
    if (!fs) return;
    const f = new fs.File(uri);
    if (f.exists) f.delete();
  } catch {
    // Si no se puede borrar, queda huérfana: no es grave
  }
}

// Solo en desarrollo web: permite probar la extracción de color desde la consola.
if (typeof __DEV__ !== "undefined" && __DEV__ && Platform.OS === "web") {
  globalThis.__armarioExtraerColores = extraerColores;
  globalThis.__armarioGuardarFoto = guardarFoto;
}
