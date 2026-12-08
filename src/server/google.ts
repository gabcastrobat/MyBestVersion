// Inicio de sesión con Google: verificar el ID token. SOLO servidor.
// La app consigue el token con el SDK de Google; aquí se comprueba que lo
// firmó Google, que es para NUESTRA app (audience) y que el correo está
// verificado. Nunca se confía en el correo que mande la app por su cuenta.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

// Claves públicas de Google (jose las guarda en caché y las rota solo)
const CLAVES_GOOGLE = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const EMISORES = ["https://accounts.google.com", "accounts.google.com"];

export type CuentaGoogle = { sub: string; email: string; nombre: string };

/** Client IDs de Google aceptados (GOOGLE_CLIENT_IDS, separados por coma). */
export function clientesGoogle(): string[] {
  return (process.env.GOOGLE_CLIENT_IDS ?? "")
    .split(",")
    .map((s: string) => s.trim())
    .filter((s: string) => s.length > 0);
}

export async function verificarTokenGoogle(
  idToken: unknown,
  audiencias: string[],
  claves: JWTVerifyGetKey = CLAVES_GOOGLE,
): Promise<CuentaGoogle> {
  if (typeof idToken !== "string" || !idToken) throw new Error("Falta el token de Google");
  if (!audiencias.length) throw new Error("Sin client IDs de Google configurados");
  const { payload } = await jwtVerify(idToken, claves, {
    issuer: EMISORES,
    audience: audiencias,
    algorithms: ["RS256"],
  });
  if (!payload.sub) throw new Error("Token de Google sin usuario");
  if (payload.email_verified !== true || typeof payload.email !== "string") {
    throw new Error("El correo de esa cuenta de Google no está verificado");
  }
  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    nombre: typeof payload.name === "string" ? payload.name.slice(0, 80) : "",
  };
}
