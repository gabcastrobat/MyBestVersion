// Cliente HTTP del backend (rutas app/api/*+api.ts).
// En desarrollo las rutas relativas van al servidor de `npx expo start`;
// en la app instalada van al `origin` configurado en app.json (EAS Hosting).
// EXPO_PUBLIC_API_URL permite forzar otra URL si hace falta.
const BASE = process.env.EXPO_PUBLIC_API_URL ?? "";

export class ErrorApi extends Error {
  constructor(mensaje, status) {
    super(mensaje);
    this.status = status;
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
  if (!res.ok) throw new ErrorApi(datos.error ?? `Error del servidor (${res.status})`, res.status);
  return datos;
}
