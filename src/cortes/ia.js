import { prepararFoto } from "../comida/ia";
import { ESPERA_LARGA_MS, llamar } from "../sync/api";
import { leerToken } from "../sync/token";

// Cliente del probador de cortes. Gemini lo llama el servidor
// (app/api/cortes/*+api.ts) para no meter la API key en la app.

// 1024 px: el generador necesita más detalle de la cara que el análisis de
// comida para que la persona salga igual (≈200-300 KB en JPEG).
const ANCHO = 1024;

/** Selfie lista para mandar: JPEG en base64 sin prefijo. */
export function prepararSelfie(uri) {
  return prepararFoto(uri, ANCHO);
}

/**
 * @param {string} imagen - base64 de prepararSelfie
 * @param {"corto"|"medio"|"largo"} [preferencia]
 */
export async function analizarRostro(imagen, preferencia) {
  return llamar("/cortes/analizar", {
    metodo: "POST",
    token: await leerToken(),
    cuerpo: { imagen, preferencia },
    espera: ESPERA_LARGA_MS,
  });
}

/**
 * @returns {Promise<{ imagen: string, mime: string, restantes: number }>}
 */
export async function probarCorte(imagen, corte, detalle) {
  return llamar("/cortes/probar", {
    metodo: "POST",
    token: await leerToken(),
    cuerpo: { imagen, corte, detalle },
    espera: ESPERA_LARGA_MS,
  });
}
