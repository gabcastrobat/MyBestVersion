import { error, hashPassword, ipDe, validarCredenciales } from "../../../src/server/auth";
import { enviarCodigo, mensajeEspera } from "../../../src/server/codigos";
import { ErrorCorreo } from "../../../src/server/correo";
import { sql } from "../../../src/server/db";
import { revisarPassword } from "../../../src/server/passwords";

// POST /api/auth/registro  { email, password, nombre } → 202 { pendiente, email }
// Crea la cuenta SIN confirmar y manda un código al correo. La sesión llega
// recién al confirmar el código (POST /api/auth/verificar): así solo se
// crean cuentas con correos reales y de quien los usa.
export async function POST(request: Request) {
  const datos = validarCredenciales(await request.json().catch(() => null));
  if ("error" in datos) return error(datos.error!, 400);

  const problema = await revisarPassword(datos.password, datos);
  if (problema) return error(problema, 400);

  const hash = await hashPassword(datos.password);
  // Si ya había una cuenta SIN confirmar con ese correo (alguien la empezó y
  // no tenía el código), se reemplaza: nunca tuvo acceso a nada. Una cuenta
  // confirmada no se toca.
  const filas = (await sql()`
    insert into usuarios (email, nombre, password_hash, email_verificado)
    values (${datos.email}, ${datos.nombre}, ${hash}, false)
    on conflict ((lower(email))) do update
      set nombre = excluded.nombre, password_hash = excluded.password_hash
      where usuarios.email_verificado = false
    returning id, email
  `) as { id: string; email: string }[];
  if (!filas[0]) return error("Ya existe una cuenta con ese correo. Inicia sesión.", 409);

  try {
    const r = await enviarCodigo(filas[0].email, "verificar", ipDe(request));
    if (!r.enviado) return error(mensajeEspera(r.espera), 429);
  } catch (e) {
    if (e instanceof ErrorCorreo) return error(e.message, 503);
    throw e;
  }
  return Response.json({ pendiente: true, email: filas[0].email }, { status: 202 });
}
