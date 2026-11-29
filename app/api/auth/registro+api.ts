import { crearToken, error, hashPassword, type Usuario, validarCredenciales } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";

// POST /api/auth/registro  { email, password, nombre } → { token, usuario }
export async function POST(request: Request) {
  const datos = validarCredenciales(await request.json().catch(() => null));
  if ("error" in datos) return error(datos.error!, 400);

  const hash = await hashPassword(datos.password);
  const filas = (await sql()`
    insert into usuarios (email, nombre, password_hash)
    values (${datos.email}, ${datos.nombre}, ${hash})
    on conflict ((lower(email))) do nothing
    returning id, email, nombre
  `) as Usuario[];
  if (!filas[0]) return error("Ya existe una cuenta con ese correo. Inicia sesión.", 409);

  return Response.json({ token: await crearToken(filas[0]), usuario: filas[0] }, { status: 201 });
}
