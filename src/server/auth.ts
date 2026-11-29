// Cuentas: hash de contraseñas y tokens de sesión. SOLO servidor.
import { jwtVerify, SignJWT } from "jose";
import { sql } from "./db";

// 100.000 iteraciones: es el máximo que acepta el runtime de EAS Hosting
// (Cloudflare) para PBKDF2 y está dentro de lo recomendado para SHA-256.
const ITERACIONES = 100_000;
const DURACION_SESION = "180d";

export type Usuario = { id: string; email: string; nombre: string };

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

export async function verificarPassword(password: string, guardado: string) {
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

function secreto() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("Falta JWT_SECRET (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

export async function crearToken(usuario: Usuario) {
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
      select id, email, nombre from usuarios where id = ${payload.sub}
    `) as Usuario[];
    return filas[0] ?? null;
  } catch {
    return null;
  }
}

export function error(mensaje: string, status: number) {
  return Response.json({ error: mensaje }, { status });
}

export const noAutorizado = () => error("Tu sesión expiró. Vuelve a iniciar sesión.", 401);

export function validarCredenciales(body: unknown) {
  const { email, password, nombre } = (body ?? {}) as Record<string, unknown>;
  const e = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254) {
    return { error: "Escribe un correo válido." } as const;
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 200) {
    return { error: "La contraseña debe tener al menos 8 caracteres." } as const;
  }
  const n = typeof nombre === "string" ? nombre.trim().slice(0, 80) : "";
  return { email: e, password, nombre: n } as const;
}
