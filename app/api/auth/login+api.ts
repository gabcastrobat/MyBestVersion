import {
  anotarFallo,
  crearToken,
  demasiadosIntentos,
  error,
  ipDe,
  limpiarFallos,
  loginBloqueado,
  validarCredenciales,
  verificarPassword,
} from "../../../src/server/auth";
import { sql } from "../../../src/server/db";

// POST /api/auth/login  { email, password } → { token, usuario }
// Tras varios intentos fallidos seguidos (por correo o por IP) responde 429
// un rato, para que no se puedan probar contraseñas a la fuerza.
export async function POST(request: Request) {
  const datos = validarCredenciales(await request.json().catch(() => null));
  // Mismo mensaje para todo: no revela si el correo existe
  const incorrecto = () => error("Correo o contraseña incorrectos.", 401);
  if ("error" in datos) return incorrecto();

  const ip = ipDe(request);
  if (await loginBloqueado(datos.email, ip)) return demasiadosIntentos();

  const filas = (await sql()`
    select id, email, nombre, password_hash from usuarios where lower(email) = ${datos.email}
  `) as { id: string; email: string; nombre: string; password_hash: string }[];
  const fila = filas[0];
  if (!fila || !(await verificarPassword(datos.password, fila.password_hash))) {
    await anotarFallo(datos.email, ip);
    return incorrecto();
  }

  await limpiarFallos(datos.email);
  const usuario = { id: fila.id, email: fila.email, nombre: fila.nombre };
  return Response.json({ token: await crearToken(usuario), usuario });
}
