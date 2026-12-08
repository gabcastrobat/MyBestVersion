// Reglas de contraseña. Las usan la app (medidor en vivo) y el servidor
// (que además la busca en filtraciones de datos, ver src/server/passwords.ts).
//
// Siguen la guía de NIST (SP 800-63B): lo que importa es el largo y no
// estar en listas de contraseñas conocidas. No se obligan mayúsculas ni
// símbolos: "Clave1!" cumple esas reglas y se adivina en segundos, una frase
// como "mi perro come mango verde" no las cumple y es mucho más fuerte.

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;

// Las más usadas (de 10+ caracteres; las cortas ya las frena el largo
// mínimo). El servidor revisa además millones de filtradas de verdad.
const COMUNES = new Set([
  "1234567890", "12345678910", "123456789012", "1234567890123", "0987654321",
  "1q2w3e4r5t", "1q2w3e4r5t6y", "qwertyuiop", "qwertyuiop123", "asdfghjkl",
  "asdfghjklñ", "zxcvbnm123", "1qaz2wsx3edc", "qazwsxedc123", "password123",
  "password1234", "passw0rd123", "contraseña", "contraseña123", "contrasena",
  "contrasena123", "micontraseña", "micontrasena", "teamo123456", "teamomucho",
  "iloveyou123", "princesa123", "superman123", "batman12345", "pokemon12345",
  "minecraft123", "football123", "baseball123", "futbol12345", "barcelona123",
  "realmadrid123", "colombia123", "colombia2024", "colombia2025", "colombia2026",
  "mexico12345", "argentina123", "1234567890qwerty", "abcdefghijk", "abc123456789",
  "aaaaaaaaaaaa", "welcome12345", "bienvenido123", "administrador", "admin1234567",
  "mybestversion", "mybestversion123", "mejorversion", "mimejorversion",
].map(normal));

// Para detectar secuencias del teclado o del abecedario (y al revés)
const SECUENCIAS = [
  "abcdefghijklmnopqrstuvwxyz",
  "01234567890123456789",
  "qwertyuiopasdfghjklñzxcvbnm",
  "qwertyuiopasdfghjklzxcvbnm",
  "1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p",
].map(normal);

/** Minúsculas y sin tildes, para comparar sin que "Á" y "a" cuenten distinto. */
function normal(s) {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function esSecuencia(p) {
  return SECUENCIAS.some((s) => {
    const doble = s + s;
    const reves = [...doble].reverse().join("");
    return doble.includes(p) || reves.includes(p);
  });
}

/** Palabras propias de la persona: no deben ser casi toda la contraseña. */
function palabrasDe({ email = "", nombre = "" } = {}) {
  const local = normal(email).split("@")[0] ?? "";
  const partes = [local, ...local.split(/[^a-z]+/), ...normal(nombre).split(/\s+/)];
  // Las más largas primero: "gabriela.castro" antes que "gabriela"
  return [...new Set(partes)].filter((w) => w.length >= 4).sort((x, y) => y.length - x.length);
}

/**
 * Por qué la contraseña NO sirve, o null si cumple las reglas locales.
 * @param {unknown} password
 * @param {{ email?: string, nombre?: string }} contexto - datos de la cuenta
 */
export function problemaPassword(password, contexto = {}) {
  if (typeof password !== "string") return "Escribe una contraseña.";
  const largo = [...password].length; // cada emoji o letra con tilde cuenta 1
  if (largo < MIN_PASSWORD) {
    return `Usa al menos ${MIN_PASSWORD} caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.`;
  }
  if (largo > MAX_PASSWORD) return `Usa como máximo ${MAX_PASSWORD} caracteres.`;

  const p = normal(password);
  if (/^(.)\1+$/u.test(p)) return "No repitas el mismo carácter una y otra vez.";
  if (/^(.{1,4})\1+$/u.test(p)) return "No repitas el mismo bloque (como abcabcabc).";
  if (esSecuencia(p)) return "Evita secuencias como 123456 o qwerty.";
  if (COMUNES.has(p) || COMUNES.has(p.replace(/[^a-z0-9]/g, ""))) {
    return "Esa contraseña es de las más usadas. Elige otra.";
  }
  // Si quitando tu nombre y tu correo casi no queda nada, se adivina fácil
  let resto = p;
  for (const w of palabrasDe(contexto)) resto = resto.split(w).join("");
  if (resto !== p && resto.replace(/[^a-z0-9]/g, "").length < 6) {
    return "No armes la contraseña con tu nombre o tu correo.";
  }
  return null;
}

/**
 * Qué tan fuerte se ve la contraseña, para el medidor de la pantalla.
 * Es una estimación (cuántas combinaciones habría que probar), no una
 * garantía: el servidor tiene la última palabra.
 * @returns {{ nivel: 0|1|2|3|4, etiqueta: string, problema: string|null }}
 */
export function fuerzaPassword(password, contexto = {}) {
  if (!password) return { nivel: 0, etiqueta: "", problema: null };
  const problema = problemaPassword(password, contexto);
  if (problema) return { nivel: 1, etiqueta: "Débil", problema };

  const chars = [...password];
  let alfabeto = 0;
  if (/[a-zñ]/.test(password)) alfabeto += 27;
  if (/[A-ZÑ]/.test(password)) alfabeto += 27;
  if (/\d/.test(password)) alfabeto += 10;
  if (/[^\p{L}\p{N}]/u.test(password)) alfabeto += 33;
  if (/[^\u0020-\u007EñÑ]/.test(password)) alfabeto += 40; // tildes, emojis…
  // Caracteres repetidos aportan menos: se cuenta la variedad real
  const distintos = new Set(chars).size;
  const efectivos = Math.min(chars.length, distintos * 1.5);
  const bits = efectivos * Math.log2(Math.max(alfabeto, 10));

  if (bits < 50) return { nivel: 2, etiqueta: "Aceptable", problema: null };
  if (bits < 70) return { nivel: 3, etiqueta: "Buena", problema: null };
  return { nivel: 4, etiqueta: "Muy buena", problema: null };
}
