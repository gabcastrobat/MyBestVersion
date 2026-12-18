import {
  anotarFallo,
  demasiadosIntentos,
  error,
  ipDe,
  limpiarFallos,
  loginBloqueado,
  normalizarEmail,
  publico,
  respuestaSesion,
} from "../../../src/server/auth";
import { comprobarCodigo, mensajeCodigoMalo } from "../../../src/server/codigos";
import { sql } from "../../../src/server/db";
import { anotarEvento } from "../../../src/server/legal";

// POST /api/auth/verificar  { email, codigo } → { token, usuario }
// Confirma el correo con el código que llegó al registrarse y abre la sesión.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizarEmail(body?.email);
  if (!email) return error("Escribe un correo válido.", 400);

  const ip = ipDe(request);
  if (await loginBloqueado(email, ip)) return demasiadosIntentos();

  if (!(await comprobarCodigo(email, "verificar", body?.codigo))) {
    await anotarFallo(email, ip);
    return error(mensajeCodigoMalo, 400);
  }
  await limpiarFallos(email);

  const filas = (await sql()`
    update usuarios set email_verificado = true
    where lower(email) = ${email}
    returning id, email, nombre, password_hash
  `) as { id: string; email: string; nombre: string; password_hash: string | null }[];
  if (!filas[0]) return error(mensajeCodigoMalo, 400);
  await anotarEvento(filas[0].id, "login", ip);
  return respuestaSesion(publico(filas[0]));
}
