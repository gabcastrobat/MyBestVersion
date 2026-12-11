import {
  canjearCodigo,
  ErrorGoogle,
  guardarConexion,
  leerState,
  redirectDe,
  sincronizarTareas,
} from "../../../src/server/googleCalendar";

// GET /api/google/callback?code=…&state=…  (lo llama Google, no la app)
// Guarda la conexión, crea el calendario "MyBestVersion", sube las tareas que
// ya había y devuelve a la app: mybestversion://google-conectado?ok=1 o ?error=…
const VOLVER = "mybestversion://google-conectado";

const volver = (params: Record<string, string>) =>
  new Response(null, { status: 302, headers: { Location: `${VOLVER}?${new URLSearchParams(params)}` } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("error")) {
    // access_denied = tocó "Cancelar" en Google
    return volver({ error: "No diste el permiso en Google." });
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return volver({ error: "Google no devolvió el permiso." });

  let quien;
  try {
    quien = await leerState(state);
  } catch {
    return volver({ error: "El enlace venció. Vuelve a tocar «Conectar con Google»." });
  }
  try {
    const tokens = await canjearCodigo(code, redirectDe(request));
    await guardarConexion(quien.usuarioId, quien.zona, tokens);
  } catch (e) {
    console.warn("Google callback:", e instanceof Error ? e.message : e);
    return volver({ error: e instanceof ErrorGoogle ? e.message : "No se pudo conectar con Google." });
  }
  // La primera subida no frena la vuelta si falla: queda el error en el estado
  const r = await sincronizarTareas(quien.usuarioId).catch(() => null);
  return volver({ ok: "1", creados: String(r?.creados ?? 0) });
}
