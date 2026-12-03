import { error, noAutorizado, passwordCorrecta, usuarioDe } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";

// DELETE /api/auth/cuenta { password } → { ok: true }
// Borra la cuenta y TODOS sus datos de la nube (datos_usuario y uso_ia se van
// en cascada). Pide la contraseña para que nadie lo haga con el celular ajeno.
export async function DELETE(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!(await passwordCorrecta(usuario.id, body?.password))) {
    return error("La contraseña no es correcta.", 403);
  }

  await sql()`delete from intentos_login where email = ${usuario.email.toLowerCase()}`;
  await sql()`delete from usuarios where id = ${usuario.id}`;
  return Response.json({ ok: true });
}
