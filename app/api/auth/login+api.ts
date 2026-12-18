import { json } from "../../../src/server/http";
import {
  anotarFallo,
  demasiadosIntentos,
  error,
  ipDe,
  limpiarFallos,
  loginBloqueado,
  publico,
  respuestaSesion,
  validarCredenciales,
  verificarPassword,
} from "../../../src/server/auth";
import { enviarCodigo } from "../../../src/server/codigos";
import { sql } from "../../../src/server/db";
import { anotarEvento } from "../../../src/server/legal";

// POST /api/auth/login  { email, password } → { token, usuario }
// Tras varios intentos fallidos seguidos (por correo o por IP) responde 429
// un rato, para que no se puedan probar contraseñas a la fuerza.
// Si la contraseña está bien pero el correo no se ha confirmado, responde
// 403 { pendiente: true } y manda un código nuevo.
export async function POST(request: Request) {
  const datos = validarCredenciales(await request.json().catch(() => null));
  // Mismo mensaje para todo: no revela si el correo existe
  const incorrecto = () => error("Correo o contraseña incorrectos.", 401);
  if ("error" in datos) return incorrecto();

  const ip = ipDe(request);
  if (await loginBloqueado(datos.email, ip)) return demasiadosIntentos();

  const filas = (await sql()`
    select id, email, nombre, password_hash, email_verificado, google_sub
    from usuarios where lower(email) = ${datos.email}
  `) as {
    id: string;
    email: string;
    nombre: string;
    password_hash: string | null;
    email_verificado: boolean;
    google_sub: string | null;
  }[];
  const fila = filas[0];

  if (fila && !fila.password_hash && fila.google_sub) {
    await anotarFallo(datos.email, ip);
    return error(
      "Esta cuenta entra con Google. Toca «Continuar con Google» o crea una contraseña con «¿Olvidaste tu contraseña?».",
      401,
    );
  }
  if (!fila || !(await verificarPassword(datos.password, fila.password_hash))) {
    await anotarFallo(datos.email, ip);
    return incorrecto();
  }
  await limpiarFallos(datos.email);

  if (!fila.email_verificado) {
    let aviso = "Te mandamos un código a tu correo para confirmarlo.";
    try {
      const r = await enviarCodigo(fila.email, "verificar", ip);
      if (!r.enviado) aviso = "Escribe el código que te mandamos a tu correo.";
    } catch (e) {
      aviso = e instanceof Error ? e.message : "No se pudo enviar el código.";
    }
    return json({ error: aviso, pendiente: true, email: fila.email }, { status: 403 });
  }

  await anotarEvento(fila.id, "login", ip);
  return respuestaSesion(publico(fila));
}
