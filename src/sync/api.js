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

// Sin tope, un fetch puede quedarse colgado para siempre con mala señal (en
// React Native no tiene timeout propio). Para el sync eso es grave: la
// sincronización en curso nunca termina y todas las siguientes la esperan.
export const ESPERA_NORMAL_MS = 30_000;
// La IA (fotos), subir varios MB y pasar tareas a Google tardan más
export const ESPERA_LARGA_MS = 90_000;

/**
 * @param {string} ruta
 * @param {{ metodo?: string, token?: string, cuerpo?: any, espera?: number }} [opciones]
 *   espera: milisegundos antes de rendirse (por defecto ESPERA_NORMAL_MS)
 */
export async function llamar(ruta, { metodo = "GET", token, cuerpo, espera = ESPERA_NORMAL_MS } = {}) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), espera);
  try {
    let res;
    try {
      res = await fetch(`${BASE}/api${ruta}`, {
        method: metodo,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: control.signal,
      });
    } catch {
      throw control.signal.aborted
        ? new ErrorApi("El servidor tardó demasiado en responder. Revisa tu internet e intenta otra vez.", 0)
        : new ErrorApi("Sin conexión con el servidor. Revisa tu internet.", 0);
    }
    // El reloj sigue corriendo mientras llega el cuerpo: si se corta a mitad,
    // json() falla y queda como respuesta vacía (abajo sale el error del status)
    const datos = await res.json().catch(() => ({}));
    if (control.signal.aborted) {
      throw new ErrorApi("El servidor tardó demasiado en responder. Revisa tu internet e intenta otra vez.", 0);
    }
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
  } finally {
    clearTimeout(reloj);
  }
}
