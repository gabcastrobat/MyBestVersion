import { Linking, Platform } from "react-native";
import { RUTA_POLITICA } from "./legal.js";

// La política vive en el servidor (public/privacidad.html). En la app
// instalada se abre en el dominio publicado; en web, en el mismo sitio.
const ORIGEN = process.env.EXPO_PUBLIC_API_URL ?? "https://mybestversion.expo.app";

export function urlPolitica(ancla = "") {
  const base = Platform.OS === "web" ? "" : ORIGEN;
  return `${base}${RUTA_POLITICA}${ancla ? `#${ancla}` : ""}`;
}

/** Abre la Política de Tratamiento (o una sección: "derechos", "borrar-cuenta"...). */
export async function abrirPolitica(ancla) {
  const url = urlPolitica(ancla);
  try {
    const wb = require("expo-web-browser");
    if (wb?.openBrowserAsync) return await wb.openBrowserAsync(url);
  } catch {}
  return Linking.openURL(url);
}

// Correo para consultas y reclamos de datos personales (art. 14 y 15 Ley
// 1581). Va por variable de entorno para no dejar un correo personal en el
// repositorio. Sin él, la app manda a la sección de contacto de la política.
export const CORREO_DATOS = process.env.EXPO_PUBLIC_CORREO_DATOS ?? "";

/** Abre el correo para una consulta o reclamo, o la sección de contacto. */
export function escribirConsulta(asunto = "Consulta sobre mis datos personales") {
  if (!CORREO_DATOS) return abrirPolitica("contacto");
  return Linking.openURL(`mailto:${CORREO_DATOS}?subject=${encodeURIComponent(asunto)}`);
}
