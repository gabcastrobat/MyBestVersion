import { json } from "../../../src/server/http";
import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { ErrorGoogle, redirectDe, urlConexion } from "../../../src/server/googleCalendar";
import { zonaValida } from "../../../src/server/planGoogle";

// POST /api/google/iniciar { zona } → { url }
// La app abre esa URL en el navegador: es la pantalla de permisos de Google.
// Google vuelve a /api/google/callback con un `state` firmado que dice de quién es.
export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  const body = (await request.json().catch(() => null)) as { zona?: unknown } | null;
  const zona = zonaValida(body?.zona) ? body.zona : "America/Bogota";
  try {
    return json({ url: await urlConexion(usuario.id, zona, redirectDe(request)) });
  } catch (e) {
    if (e instanceof ErrorGoogle) return error(e.message, 503);
    throw e;
  }
}
