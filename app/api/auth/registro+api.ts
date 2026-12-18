import { json } from "../../../src/server/http";
import { error, hashPassword, ipDe, validarCredenciales } from "../../../src/server/auth";
import { enviarCodigo, mensajeEspera } from "../../../src/server/codigos";
import { ErrorCorreo } from "../../../src/server/correo";
import { sql } from "../../../src/server/db";
import { anotarEvento, registrarAutorizacion } from "../../../src/server/legal";
import { revisarPassword } from "../../../src/server/passwords";
import { aceptacionValida } from "../../../src/utils/legal.js";

// POST /api/auth/registro
//   { email, password, nombre, acepta: { politica: true, edad: true, sensibles?: boolean } }
//   → 202 { pendiente, email }
// `acepta` es la autorización previa, expresa e informada (art. 9 Ley 1581):
// sin ella no se crea la cuenta. Queda guardada como prueba en `autorizaciones`.
// Crea la cuenta SIN confirmar y manda un código al correo. La sesión llega
// recién al confirmar el código (POST /api/auth/verificar): así solo se
// crean cuentas con correos reales y de quien los usa.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const datos = validarCredenciales(body);
  if ("error" in datos) return error(datos.error!, 400);
  const acepta = body?.acepta as { politica?: unknown; edad?: unknown; sensibles?: unknown } | undefined;
  if (!aceptacionValida(acepta)) {
    return error("Para crear la cuenta acepta la Política de Tratamiento de Datos y confirma tu edad.", 400);
  }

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

  // Prueba de la autorización: las dos decisiones, con la versión de la política
  const ip = ipDe(request);
  await registrarAutorizacion(filas[0].id, "tratamiento", true, ip, "registro");
  await registrarAutorizacion(filas[0].id, "sensibles", acepta!.sensibles === true, ip, "registro");
  await anotarEvento(filas[0].id, "registro", ip);

  try {
    const r = await enviarCodigo(filas[0].email, "verificar", ip);
    if (!r.enviado) return error(mensajeEspera(r.espera), 429);
  } catch (e) {
    if (e instanceof ErrorCorreo) return error(e.message, 503);
    throw e;
  }
  return json({ pendiente: true, email: filas[0].email }, { status: 202 });
}
