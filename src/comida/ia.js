import { Platform } from "react-native";
import { llamar } from "../sync/api";
import { leerToken } from "../sync/token";

// Análisis de comida con IA (ver app/api/comida/analizar+api.ts).
// La foto se reduce a 1024 px antes de enviarse: es suficiente para
// reconocer el plato y gasta mucho menos datos.

function manipulador() {
  try {
    return require("expo-image-manipulator");
  } catch {
    return null;
  }
}

/** JPEG reducido en base64 (sin el prefijo data:). null si no se pudo. */
export async function fotoABase64(uri) {
  const mod = manipulador();
  if (!mod) return null;
  const imagen = await mod.ImageManipulator.manipulate(uri).resize({ width: 1024 }).renderAsync();
  const r = await imagen.saveAsync({ base64: true, compress: 0.7, format: mod.SaveFormat.JPEG });
  return r.base64 ?? null;
}

/**
 * @param {{ uri?: string, texto?: string, momento?: string, restante?: number }} datos
 * @returns {Promise<{ es_comida, nombre, items, consejo, confianza }>}
 */
export async function analizarComida({ uri, texto, momento, restante }) {
  let imagen;
  if (uri) {
    imagen = await fotoABase64(uri);
    if (!imagen) {
      throw new Error(
        Platform.OS === "web"
          ? "No se pudo leer la foto en este navegador."
          : "Actualiza la app para analizar fotos. Mientras tanto, describe tu comida.",
      );
    }
  }
  const token = await leerToken();
  return llamar("/comida/analizar", {
    metodo: "POST",
    token,
    cuerpo: { imagen, texto: texto?.trim() || undefined, momento, restante },
  });
}

/** Mensaje del cuy según cómo va el día (sin culpa, como el resto de la app). */
export function mensajeCuyComida({ consumido, meta, comidas }) {
  if (!meta) return "Cuéntame un poco de ti y calculo tus metas del día.";
  if (comidas === 0) return "¿Qué vas a comer hoy? Tómale una foto y yo hago las cuentas.";
  const pct = consumido / meta;
  if (pct < 0.5) return "Buen comienzo. Recuerda incluir proteína en tu próxima comida.";
  if (pct < 0.9) return "Vas muy bien. Un vaso de agua no cae mal ahora.";
  if (pct <= 1.1) return "¡Justo en tu meta! Así se construye un hábito.";
  return "Hoy comiste un poco más, y está bien. Mañana es otro día. 💛";
}
