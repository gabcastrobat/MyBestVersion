import { ESPERA_LARGA_MS, llamar } from "../sync/api";
import { leerToken } from "../sync/token";

// Cliente del análisis con IA (la llamada a Gemini la hace el servidor,
// en app/api/comida/analizar+api.ts, para no meter la API key en la app).

function cargarManipulador() {
  try {
    return require("expo-image-manipulator");
  } catch {
    return null;
  }
}

/**
 * Reduce la foto a 768 px de ancho en JPEG (≈100-200 KB): la IA la lee igual
 * de bien y sube mucho más rápido con datos móviles.
 * @param {number} ancho - otro ancho si hace falta más detalle (ej: cortes)
 * @returns {Promise<string>} base64 sin prefijo
 */
export async function prepararFoto(uri, ancho = 768) {
  const mod = cargarManipulador();
  if (!mod)
    throw new Error(
      "Esta versión de la app no puede procesar fotos. Actualiza el APK.",
    );
  const ctx = mod.ImageManipulator.manipulate(uri).resize({ width: ancho });
  const imagen = await ctx.renderAsync();
  const r = await imagen.saveAsync({
    base64: true,
    compress: 0.7,
    format: mod.SaveFormat.JPEG,
  });
  if (!r?.base64) throw new Error("No se pudo leer la foto.");
  return r.base64;
}

/**
 * Pide al servidor que analice la comida.
 * @param {{ uri?: string, texto?: string }} entrada
 * @returns {Promise<{ esComida, nombre, items, nota }>}
 */
export async function analizar({ uri, texto }) {
  const token = await leerToken();
  const imagen = uri ? await prepararFoto(uri) : undefined;
  return llamar("/comida/analizar", {
    metodo: "POST",
    token,
    cuerpo: { imagen, texto: texto?.trim() || undefined },
    espera: ESPERA_LARGA_MS,
  });
}
