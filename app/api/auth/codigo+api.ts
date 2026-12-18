import { json } from "../../../src/server/http";
import { error, ipDe, normalizarEmail } from "../../../src/server/auth";
import { enviarCodigo, mensajeEspera } from "../../../src/server/codigos";
import { ErrorCorreo } from "../../../src/server/correo";
import { sql } from "../../../src/server/db";

// POST /api/auth/codigo  { email, proposito: "verificar" | "recuperar" } → { ok }
// Manda (o vuelve a mandar) un código al correo:
//  - verificar: para confirmar una cuenta recién creada.
//  - recuperar: "olvidé mi contraseña" (o crear una si entras con Google).
// Responde lo mismo exista o no la cuenta: no sirve para averiguar quién
// tiene cuenta.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizarEmail(body?.email);
  if (!email) return error("Escribe un correo válido.", 400);
  const proposito = body?.proposito === "verificar" ? "verificar" : "recuperar";

  const filas = (await sql()`
    select email, email_verificado from usuarios where lower(email) = ${email}
  `) as { email: string; email_verificado: boolean }[];
  const fila = filas[0];
  const corresponde =
    !!fila && (proposito === "recuperar" || !fila.email_verificado);

  if (corresponde) {
    try {
      const r = await enviarCodigo(fila.email, proposito, ipDe(request));
      if (!r.enviado) return error(mensajeEspera(r.espera), 429);
    } catch (e) {
      if (e instanceof ErrorCorreo) return error(e.message, 503);
      throw e;
    }
  }
  return json({ ok: true });
}
