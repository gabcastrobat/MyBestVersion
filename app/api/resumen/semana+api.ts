import { json } from "../../../src/server/http";
import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { ErrorIA } from "../../../src/server/gemini";
import { tieneAutorizacion } from "../../../src/server/legal";
import { resumirSemana } from "../../../src/server/resumenIa";
import {
  conUsoReservado,
  devolverUso,
  LIMITE_DIARIO_IA,
  reservarUso,
} from "../../../src/server/usoIa";

// POST /api/resumen/semana { datos } → { titular, resumen, logros, mejorar, plan, frase }
// `datos` son los números de la semana que arma la app (src/resumen/semana.js).
// Gasta del mismo tope diario de IA que el análisis de comida.

const MAX_DATOS = 12_000; // caracteres del JSON (la app manda ~2 KB)

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

  let body: { datos?: unknown };
  try {
    body = await request.json();
  } catch {
    return error("JSON inválido.", 400);
  }
  const datos = body?.datos;
  if (!datos || typeof datos !== "object" || Array.isArray(datos))
    return error("Faltan los datos de la semana.", 400);
  if (JSON.stringify(datos).length > MAX_DATOS)
    return error("Los datos de la semana son demasiado grandes.", 413);

  // Sin autorización de datos sensibles no viajan a la IA las comidas ni el
  // ánimo del diario (art. 6 Ley 1581): el resumen sale con lo demás.
  if (!(await tieneAutorizacion(usuario.id, "sensibles"))) {
    delete (datos as Record<string, unknown>).comida;
    delete (datos as Record<string, unknown>).bitacoras;
  }

  try {
    if ((await reservarUso(usuario.id)) === null) {
      return error(`Llegaste al límite de ${LIMITE_DIARIO_IA} usos de IA por hoy. Vuelve mañana.`, 429);
    }
    // Si la IA falla (lanza) el uso se devuelve
    const resumen = await conUsoReservado(
      () => devolverUso(usuario.id),
      () => resumirSemana(datos),
    );
    return json(resumen);
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error armando el resumen semanal:", e);
    return error("Error inesperado armando el resumen.", 500);
  }
}
