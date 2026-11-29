// Conexión a Neon. SOLO se importa desde rutas +api.ts (servidor):
// si una pantalla lo importara, DATABASE_URL terminaría dentro de la app.
import { neon } from "@neondatabase/serverless";

let cliente: ReturnType<typeof neon> | null = null;

export function sql() {
  if (!cliente) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Falta DATABASE_URL en el servidor");
    // Driver HTTP: una petición por consulta, ideal para funciones serverless
    cliente = neon(url);
  }
  return cliente;
}
