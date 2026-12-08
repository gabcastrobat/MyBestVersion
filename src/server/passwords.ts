// Contraseñas seguras en el servidor. SOLO servidor.
// Reglas locales (largo, comunes, secuencias, tu nombre) + búsqueda en las
// contraseñas filtradas de Have I Been Pwned.
import { problemaPassword } from "../utils/reglasPassword";

const URL_PWNED = "https://api.pwnedpasswords.com/range/";
const ESPERA_MS = 3000;

async function sha1Hex(texto: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-1", new TextEncoder().encode(texto)),
  );
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Cuántas veces apareció la contraseña en filtraciones, o null si no se pudo
 * revisar (sin internet o el servicio caído: no se bloquea el registro).
 *
 * Privacidad: solo viajan los 5 primeros caracteres del hash SHA-1
 * ("k-anonimato"); la contraseña y su hash completo nunca salen del servidor.
 * `Add-Padding` hace que todas las respuestas pesen parecido.
 */
export async function vecesFiltrada(password: string): Promise<number | null> {
  const hash = await sha1Hex(password);
  const prefijo = hash.slice(0, 5);
  const sufijo = hash.slice(5);
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), ESPERA_MS);
  try {
    const res = await fetch(URL_PWNED + prefijo, {
      headers: { "Add-Padding": "true", "User-Agent": "password-check" },
      signal: control.signal,
    });
    if (!res.ok) return null;
    for (const linea of (await res.text()).split("\n")) {
      const [s, n] = linea.trim().split(":");
      if (s === sufijo) return Number(n) || 0; // las de relleno traen 0
    }
    return 0;
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

/** Mensaje para la persona si la contraseña no sirve; null si está bien. */
export async function revisarPassword(
  password: unknown,
  contexto: { email?: string; nombre?: string } = {},
): Promise<string | null> {
  const problema = problemaPassword(password, contexto);
  if (problema) return problema;
  const veces = await vecesFiltrada(password as string);
  if (veces === null) {
    console.warn("No se pudo revisar la contraseña en Have I Been Pwned");
    return null;
  }
  if (veces > 0) {
    return "Esa contraseña aparece en filtraciones de datos de otros sitios. Elige otra que no uses en ninguna parte.";
  }
  return null;
}
