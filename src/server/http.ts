// Respuestas JSON del servidor con cabeceras de seguridad. SOLO servidor.
//
// - no-store: las respuestas llevan tokens de sesión y datos personales;
//   ningún proxy ni caché del navegador debe guardarlas.
// - nosniff: el navegador no adivina otro tipo de contenido (evita que un
//   JSON se interprete como HTML/script).
// - no-referrer: si alguien abre la API en el navegador, la URL no se filtra
//   a otros sitios.
const CABECERAS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

/** Como Response.json, pero con las cabeceras de seguridad. */
export function json(datos: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(CABECERAS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return Response.json(datos, { ...init, headers });
}
