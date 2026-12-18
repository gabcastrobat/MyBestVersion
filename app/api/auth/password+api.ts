import { json } from "../../../src/server/http";
import {
  crearToken,
  error,
  guardarPassword,
  hashPassword,
  ipDe,
  noAutorizado,
  passwordCorrecta,
  usuarioDe,
} from "../../../src/server/auth";
import { anotarEvento } from "../../../src/server/legal";
import { revisarPassword } from "../../../src/server/passwords";

// POST /api/auth/password { actual, nueva } → { token, usuario }
// Cambia la contraseña. Los tokens anteriores dejan de valer (se cierran las
// sesiones de los otros dispositivos); este recibe uno nuevo.
// Una cuenta de Google sin contraseña crea la suya con el código del correo
// (POST /api/auth/codigo + /api/auth/restablecer).
export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

  const body = (await request.json().catch(() => null)) as
    | { actual?: unknown; nueva?: unknown }
    | null;
  if (!usuario.tienePassword) {
    return error("Tu cuenta entra con Google. Crea tu contraseña con el código del correo.", 400);
  }
  if (!(await passwordCorrecta(usuario.id, body?.actual))) {
    return error("La contraseña actual no es correcta.", 403);
  }
  if (body?.nueva === body?.actual) return error("La nueva tiene que ser distinta.", 400);
  const problema = await revisarPassword(body?.nueva, usuario);
  if (problema) return error(problema, 400);

  const nuevo = await guardarPassword(usuario.id, await hashPassword(body!.nueva as string));
  await anotarEvento(usuario.id, "password_cambiada", ipDe(request));
  return json({ token: await crearToken(nuevo), usuario: nuevo });
}
