import { json } from "../../../src/server/http";
import { error, ipDe, noAutorizado, passwordCorrecta, usuarioDe } from "../../../src/server/auth";
import { comprobarCodigo, enviarCodigo, mensajeCodigoMalo, mensajeEspera } from "../../../src/server/codigos";
import { ErrorCorreo } from "../../../src/server/correo";
import { sql } from "../../../src/server/db";
import { borrarConexion } from "../../../src/server/googleCalendar";

// POST /api/auth/cuenta → { ok }
// Manda al correo el código para confirmar el borrado (para cuentas que
// entran con Google y no tienen contraseña que escribir).
export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  try {
    const r = await enviarCodigo(usuario.email.toLowerCase(), "borrar", ipDe(request));
    if (!r.enviado) return error(mensajeEspera(r.espera), 429);
  } catch (e) {
    if (e instanceof ErrorCorreo) return error(e.message, 503);
    throw e;
  }
  return json({ ok: true });
}

// DELETE /api/auth/cuenta { password } o { codigo } → { ok: true }
// Borra la cuenta y TODOS sus datos de la nube (datos_usuario y uso_ia se van
// en cascada). Pide la contraseña (o el código del correo) para que nadie lo
// haga con el celular ajeno.
export async function DELETE(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

  const body = (await request.json().catch(() => null)) as
    | { password?: unknown; codigo?: unknown }
    | null;
  const email = usuario.email.toLowerCase();
  if (body?.codigo !== undefined) {
    if (!(await comprobarCodigo(email, "borrar", body.codigo))) {
      return error(mensajeCodigoMalo, 403);
    }
  } else if (!(await passwordCorrecta(usuario.id, body?.password))) {
    return error("La contraseña no es correcta.", 403);
  }

  // Si tenía Google Calendar conectado, se revoca el permiso allá también
  await borrarConexion(usuario.id).catch(() => {});
  await sql()`delete from intentos_login where email = ${email}`;
  await sql()`delete from codigos_email where email = ${email}`;
  await sql()`delete from usuarios where id = ${usuario.id}`;
  return json({ ok: true });
}
