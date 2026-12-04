import { diagnosticarGemini } from "../../../src/server/gemini";
import { tablaUsoIaExiste } from "../../../src/server/usoIa";

// GET /api/comida/estado → revisa si el análisis de comida puede funcionar.
// Ábrelo en el navegador: https://mybestversion.expo.app/api/comida/estado
// No gasta cuota de Gemini (solo consulta los datos del modelo) y nunca
// devuelve la clave ni la cadena de la base de datos, solo si funcionan.

export async function GET() {
  const gemini = await diagnosticarGemini();

  let baseDeDatos: { ok: boolean; problema: string | null };
  if (!process.env.DATABASE_URL) {
    baseDeDatos = { ok: false, problema: "Falta DATABASE_URL en el servidor." };
  } else {
    try {
      baseDeDatos = (await tablaUsoIaExiste())
        ? { ok: true, problema: null }
        : { ok: false, problema: "Falta la tabla uso_ia: corre npm run db:migrar." };
    } catch {
      baseDeDatos = { ok: false, problema: "No se pudo conectar a la base de datos." };
    }
  }

  const jwt = process.env.JWT_SECRET
    ? { ok: true, problema: null }
    : { ok: false, problema: "Falta JWT_SECRET: nadie puede iniciar sesión." };

  return Response.json({
    todoBien: gemini.ok && baseDeDatos.ok && jwt.ok,
    gemini,
    baseDeDatos,
    sesion: jwt,
  });
}
