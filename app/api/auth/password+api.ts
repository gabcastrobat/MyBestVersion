import {
  crearToken,
  error,
  hashPassword,
  noAutorizado,
  passwordCorrecta,
  passwordValida,
  usuarioDe,
} from "../../../src/server/auth";
import { sql } from "../../../src/server/db";

// POST /api/auth/password { actual, nueva } → { token }
// Cambia la contraseña. Los tokens anteriores dejan de valer (se cierran las
// sesiones de los otros dispositivos); este recibe uno nuevo.
export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

  const body = (await request.json().catch(() => null)) as
    | { actual?: unknown; nueva?: unknown }
    | null;
  if (!passwordValida(body?.nueva)) {
    return error("La contraseña nueva debe tener al menos 8 caracteres.", 400);
  }
  if (!(await passwordCorrecta(usuario.id, body?.actual))) {
    return error("La contraseña actual no es correcta.", 403);
  }

  const hash = await hashPassword(body.nueva);
  // El momento del cambio sale del MISMO reloj que firma el token (en
  // segundos, como `iat`): así el token nuevo nunca queda "antes" del cambio.
  const segundos = Math.floor(Date.now() / 1000);
  await sql()`
    update usuarios
    set password_hash = ${hash},
        password_cambiado_en = to_timestamp(${segundos})
    where id = ${usuario.id}
  `;
  return Response.json({ token: await crearToken(usuario) });
}
