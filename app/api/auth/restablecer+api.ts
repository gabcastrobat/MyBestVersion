import {
  anotarFallo,
  demasiadosIntentos,
  error,
  guardarPassword,
  hashPassword,
  ipDe,
  limpiarFallos,
  loginBloqueado,
  normalizarEmail,
  respuestaSesion,
} from "../../../src/server/auth";
import { comprobarCodigo, mensajeCodigoMalo } from "../../../src/server/codigos";
import { sql } from "../../../src/server/db";
import { anotarEvento } from "../../../src/server/legal";
import { revisarPassword } from "../../../src/server/passwords";

// POST /api/auth/restablecer  { email, codigo, nueva } → { token, usuario }
// Pone una contraseña nueva con el código de "olvidé mi contraseña" (también
// sirve para crear una en una cuenta que entra con Google). Cierra las
// sesiones de los otros dispositivos y confirma el correo de paso.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizarEmail(body?.email);
  if (!email) return error("Escribe un correo válido.", 400);

  const ip = ipDe(request);
  if (await loginBloqueado(email, ip)) return demasiadosIntentos();

  const filas = (await sql()`
    select id, nombre from usuarios where lower(email) = ${email}
  `) as { id: string; nombre: string }[];
  const fila = filas[0];

  // La contraseña se revisa ANTES de gastar el código, para que un "es muy
  // débil" no obligue a pedir otro código.
  if (fila) {
    const problema = await revisarPassword(body?.nueva, { email, nombre: fila.nombre });
    if (problema) return error(problema, 400);
  }
  if (!fila || !(await comprobarCodigo(email, "recuperar", body?.codigo))) {
    await anotarFallo(email, ip);
    return error(mensajeCodigoMalo, 400);
  }
  await limpiarFallos(email);

  const usuario = await guardarPassword(fila.id, await hashPassword(body!.nueva as string));
  await anotarEvento(fila.id, "password_restablecida", ip);
  return respuestaSesion(usuario);
}
