import { crearToken, error, validarCredenciales, verificarPassword } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";

// POST /api/auth/login  { email, password } → { token, usuario }
export async function POST(request: Request) {
  const datos = validarCredenciales(await request.json().catch(() => null));
  // Mismo mensaje para todo: no revela si el correo existe
  const incorrecto = () => error("Correo o contraseña incorrectos.", 401);
  if ("error" in datos) return incorrecto();

  const filas = (await sql()`
    select id, email, nombre, password_hash from usuarios where lower(email) = ${datos.email}
  `) as { id: string; email: string; nombre: string; password_hash: string }[];
  const fila = filas[0];
  if (!fila || !(await verificarPassword(datos.password, fila.password_hash))) return incorrecto();

  const usuario = { id: fila.id, email: fila.email, nombre: fila.nombre };
  return Response.json({ token: await crearToken(usuario), usuario });
}
