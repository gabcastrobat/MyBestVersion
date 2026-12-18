import { json } from "../../../src/server/http";
import { noAutorizado, usuarioDe } from "../../../src/server/auth";

// GET /api/auth/yo → { usuario }   (comprueba que la sesión siga válida)
export async function GET(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  return json({ usuario });
}
