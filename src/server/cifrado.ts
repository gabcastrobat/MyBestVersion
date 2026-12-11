// Cifrado de secretos guardados en la base (el refresh token de Google).
// AES-GCM de Web Crypto (existe en EAS Hosting/Cloudflare y en Node). Si
// alguien copia la tabla, sin la clave del servidor no le sirve de nada.

const b64 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const deB64 = (texto: string) => {
  const s = atob(texto.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function claveDe(secreto: string) {
  if (!secreto || secreto.length < 32) throw new Error("Falta la clave para cifrar (32+ caracteres)");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mbv-google:${secreto}`));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Texto → "v1.<iv>.<cifrado>" (base64url). */
export async function cifrar(texto: string, secreto: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await claveDe(secreto),
    new TextEncoder().encode(texto),
  );
  return `v1.${b64(iv)}.${b64(new Uint8Array(datos))}`;
}

/** Lanza si el texto fue alterado o la clave cambió. */
export async function descifrar(guardado: string, secreto: string) {
  const [v, iv, datos] = guardado.split(".");
  if (v !== "v1" || !iv || !datos) throw new Error("Formato cifrado desconocido");
  const plano = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: deB64(iv) },
    await claveDe(secreto),
    deB64(datos),
  );
  return new TextDecoder().decode(plano);
}
