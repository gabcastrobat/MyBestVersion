// Cuentas: hash de contraseñas y tokens de sesión. SOLO servidor.
import { jwtVerify, SignJWT } from "jose";
import { tokenVigente } from "../utils/legal.js";
import { sql } from "./db";
import { json } from "./http";

// 100.000 iteraciones: es el máximo que acepta el runtime de EAS Hosting
// (Cloudflare) para PBKDF2 y está dentro de lo recomendado para SHA-256.
const ITERACIONES = 100_000;
const DURACION_SESION = "180d";

/** Lo que ve la app de la cuenta. Sin contraseña = entra solo con Google. */
export type Usuario = { id: string; email: string; nombre: string; tienePassword: boolean };

type FilaUsuario = { id: string; email: string; nombre: string; password_hash: string | null };

export const publico = (f: FilaUsuario): Usuario => ({
  id: f.id,
  email: f.email,
  nombre: f.nombre,
  tienePassword: !!f.password_hash,
});

/** Correo en minúsculas y sin espacios, o null si no parece un correo. */
export function normalizarEmail(email: unknown) {
  const e = typeof email === "string" ? email.trim().toLowerCase() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254 ? e : null;
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derivar(password: string, sal: Uint8Array, iteraciones: number) {
  const clave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: iteraciones },
    clave,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(password, sal, ITERACIONES);
  return `pbkdf2$${ITERACIONES}$${b64(sal)}$${b64(hash)}`;
}

export async function verificarPassword(password: string, guardado: string | null) {
  if (!guardado) return false; // cuenta de Google sin contraseña
  const [tipo, iter, sal, hash] = guardado.split("$");
  if (tipo !== "pbkdf2") return false;
  const calculado = await derivar(password, deB64(sal), Number(iter));
  const esperado = deB64(hash);
  if (calculado.length !== esperado.length) return false;
  // Comparación de tiempo constante
  let dif = 0;
  for (let i = 0; i < calculado.length; i++) dif |= calculado[i] ^ esperado[i];
  return dif === 0;
}

export function secreto() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("Falta JWT_SECRET (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

export async function crearToken(usuario: Pick<Usuario, "id" | "email">) {
  return new SignJWT({ email: usuario.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(usuario.id)
    .setIssuedAt()
    .setExpirationTime(DURACION_SESION)
    .sign(secreto());
}

/** Usuario dueño del token "Authorization: Bearer ..." o null. */
export async function usuarioDe(request: Request): Promise<Usuario | null> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const filas = (await sql()`
      select id, email, nombre, password_hash, password_cambiado_en, sesiones_desde
      from usuarios where id = ${payload.sub} and email_verificado
    `) as (FilaUsuario & {
      password_cambiado_en: string | null;
      sesiones_desde: string | null;
    })[];
    const fila = filas[0];
    if (!fila) return null;
    // Un token emitido antes de cambiar la contraseña, o antes de "cerrar
    // sesión en todos los dispositivos", ya no vale.
    if (!tokenVigente(payload.iat, fila.password_cambiado_en, fila.sesiones_desde)) return null;
    return publico(fila);
  } catch {
    return null;
  }
}

/** Comprueba la contraseña de un usuario ya identificado (por su id). */
export async function passwordCorrecta(usuarioId: string, password: unknown) {
  if (typeof password !== "string" || !password) return false;
  const filas = (await sql()`
    select password_hash from usuarios where id = ${usuarioId}
  `) as { password_hash: string | null }[];
  return !!filas[0] && (await verificarPassword(password, filas[0].password_hash));
}

/** Guarda una contraseña nueva y cierra las sesiones de los otros dispositivos. */
export async function guardarPassword(usuarioId: string, hash: string) {
  // El momento del cambio sale del MISMO reloj que firma el token (en
  // segundos, como `iat`): así el token nuevo nunca queda "antes" del cambio.
  const segundos = Math.floor(Date.now() / 1000);
  const filas = (await sql()`
    update usuarios
    set password_hash = ${hash},
        password_cambiado_en = to_timestamp(${segundos}),
        email_verificado = true
    where id = ${usuarioId}
    returning id, email, nombre, password_hash
  `) as FilaUsuario[];
  return publico(filas[0]);
}

/**
 * "Cerrar sesión en todos los dispositivos": invalida todos los tokens
 * emitidos hasta ahora. Devuelve el usuario para emitirle uno nuevo a ESTE
 * dispositivo (mismo reloj en segundos que `iat`, como guardarPassword).
 */
export async function cerrarSesiones(usuarioId: string) {
  const segundos = Math.floor(Date.now() / 1000);
  const filas = (await sql()`
    update usuarios set sesiones_desde = to_timestamp(${segundos})
    where id = ${usuarioId}
    returning id, email, nombre, password_hash
  `) as FilaUsuario[];
  return publico(filas[0]);
}

/** Respuesta de "ya entraste": token de sesión + datos de la cuenta. */
export async function respuestaSesion(u: Usuario, status = 200) {
  return json({ token: await crearToken(u), usuario: u }, { status });
}

// ─── Límite de intentos de inicio de sesión ────────────────────────────────

const VENTANA_MIN = 15;
const MAX_POR_EMAIL = 8; // en VENTANA_MIN minutos
const MAX_POR_IP = 30; // varias cuentas desde la misma red

/** IP del cliente según el proxy de EAS Hosting (Cloudflare). */
export function ipDe(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    ""
  );
}

/** ¿Hay demasiados intentos fallidos recientes para este correo o esta IP? */
export async function loginBloqueado(email: string, ip: string) {
  const filas = (await sql()`
    select
      count(*) filter (where email = ${email})::int as por_email,
      count(*) filter (where ip = ${ip} and ${ip} <> '')::int as por_ip
    from intentos_login
    where creado_en > now() - make_interval(mins => ${VENTANA_MIN})
      and (email = ${email} or ip = ${ip})
  `) as { por_email: number; por_ip: number }[];
  const f = filas[0] ?? { por_email: 0, por_ip: 0 };
  return f.por_email >= MAX_POR_EMAIL || f.por_ip >= MAX_POR_IP;
}

export async function anotarFallo(email: string, ip: string) {
  await sql()`insert into intentos_login (email, ip) values (${email}, ${ip})`;
  // Limpieza: lo de hace más de un día ya no sirve para nada
  await sql()`delete from intentos_login where creado_en < now() - interval '1 day'`;
}

export async function limpiarFallos(email: string) {
  await sql()`delete from intentos_login where email = ${email}`;
}

export const demasiadosIntentos = () =>
  error(`Demasiados intentos. Espera ${VENTANA_MIN} minutos y vuelve a probar.`, 429);

export function error(mensaje: string, status: number) {
  return json({ error: mensaje }, { status });
}

export const noAutorizado = () => error("Tu sesión expiró. Vuelve a iniciar sesión.", 401);

/** Forma de los datos (las reglas de la contraseña van en passwords.ts). */
export function validarCredenciales(body: unknown) {
  const { email, password, nombre } = (body ?? {}) as Record<string, unknown>;
  const e = normalizarEmail(email);
  if (!e) return { error: "Escribe un correo válido." } as const;
  if (typeof password !== "string" || !password || password.length > 400) {
    return { error: "Escribe tu contraseña." } as const;
  }
  const n = typeof nombre === "string" ? nombre.trim().slice(0, 80) : "";
  return { email: e, password, nombre: n } as const;
}
