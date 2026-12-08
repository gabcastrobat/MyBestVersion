// Cliente HTTP del backend (rutas app/api/*+api.ts).
// En desarrollo las rutas relativas van al servidor de `npx expo start`;
// en la app instalada van al `origin` configurado en app.json (EAS Hosting).
// EXPO_PUBLIC_API_URL permite forzar otra URL si hace falta.
const BASE = process.env.EXPO_PUBLIC_API_URL ?? "";

export class ErrorApi extends Error {
  /** @param {object} datos - el cuerpo de la respuesta (ej: { pendiente: true }) */
  constructor(mensaje, status, datos = {}) {
    super(mensaje);
    this.status = status;
    this.datos = datos;
  }
}

export async function llamar(ruta, { metodo = "GET", token, cuerpo } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/api${ruta}`, {
      method: metodo,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi("Sin conexión con el servidor. Revisa tu internet.", 0);
  }
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Un 404 sin mensaje propio = la ruta no existe en el servidor publicado
    // (se agregó en el código pero falta `npm run api:deploy`).
    const porDefecto =
      res.status === 404
        ? "El servidor no tiene esta función todavía (falta volver a desplegarlo)."
        : `Error del servidor (${res.status})`;
    throw new ErrorApi(datos.error ?? porDefecto, res.status, datos);
  }
  return datos;
}
