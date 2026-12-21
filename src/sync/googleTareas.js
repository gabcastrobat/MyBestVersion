// Tareas → Google Calendar, lado de la app. El trabajo de verdad lo hace el
// servidor (src/server/googleCalendar.ts): aquí solo se conecta la cuenta,
// se pregunta el estado y se pide sincronizar.
import * as WebBrowser from "expo-web-browser";
import { ESPERA_LARGA_MS, llamar } from "./api";
import { leerToken } from "./token";

// La ruta app/google-conectado.jsx recibe este enlace si Android abre la app
export const VUELTA_GOOGLE = "mybestversion://google-conectado";

async function token() {
  const t = await leerToken();
  if (!t) throw new Error("Inicia sesión para conectar Google Calendar.");
  return t;
}

// "?ok=1&creados=3" → { ok: "1", creados: "3" } (el URL de React Native no trae searchParams)
function parametros(url) {
  const consulta = String(url).split("?")[1]?.split("#")[0] ?? "";
  return Object.fromEntries(
    consulta
      .split("&")
      .filter(Boolean)
      .map((p) => p.split("=").map((x) => decodeURIComponent(x.replace(/\+/g, " ")))),
  );
}

/** { conectado, email, ultimoError, sincronizadoEn } */
export async function estadoGoogle() {
  return llamar("/google/estado", { token: await token() });
}

/**
 * Abre la pantalla de permisos de Google y espera la vuelta.
 * @returns {{ conectado: boolean, creados?: number, cancelado?: boolean }}
 */
export async function conectarGoogle() {
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Bogota";
  const { url } = await llamar("/google/iniciar", { metodo: "POST", token: await token(), cuerpo: { zona } });
  const r = await WebBrowser.openAuthSessionAsync(url, VUELTA_GOOGLE);
  if (r.type !== "success") {
    // Si Android abrió la app por el enlace en vez de cerrar la pestaña, el
    // resultado llega como "dismiss": se confirma preguntando el estado.
    const e = await estadoGoogle().catch(() => null);
    return e?.conectado ? { conectado: true } : { conectado: false, cancelado: true };
  }
  const p = parametros(r.url);
  if (p.error) throw new Error(p.error);
  return { conectado: true, creados: Number(p.creados) || 0 };
}

export async function desconectarGoogle() {
  return llamar("/google/estado", { metodo: "DELETE", token: await token() });
}

/** Pide al servidor llevar las tareas a Google (si quedan pendientes, repite). */
export async function sincronizarTareasGoogle(tokenSesion) {
  const t = tokenSesion ?? (await token());
  let r;
  for (let i = 0; i < 4; i++) {
    r = await llamar("/google/tareas", { metodo: "POST", token: t, espera: ESPERA_LARGA_MS });
    if (!r.conectado || r.error || !r.faltan) break;
  }
  return r;
}
