import { json } from "../../../src/server/http";
import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { analizarRostro, PREFERENCIAS, type Preferencia } from "../../../src/server/cortes";
import { faltaAutorizacion, tieneAutorizacion } from "../../../src/server/legal";
import { ErrorIA } from "../../../src/server/gemini";
import {
  conUsoReservado,
  devolverUso,
  LIMITE_DIARIO_IA,
  reservarUso,
} from "../../../src/server/usoIa";

// POST /api/cortes/analizar { imagen: base64 JPEG, preferencia?: "corto"|"medio"|"largo" }
//   → { esRostro, problemaFoto, forma, explicacionForma, rasgos, cabello,
//       recomendados: [{ nombre, porque, detalle }], evitar: [{ nombre, porque }], consejo }
// Cuenta en el mismo tope diario que el análisis de comida (src/server/usoIa.ts).
// La foto no se guarda en el servidor: se manda a Gemini y se olvida.

const MAX_IMAGEN = 2_000_000; // la app manda ~200-300 KB
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  // Salud (comidas) y fotos de la cara: datos sensibles, art. 6 Ley 1581
  if (!(await tieneAutorizacion(usuario.id, "sensibles"))) return faltaAutorizacion("sensibles");

  let body: { imagen?: unknown; preferencia?: unknown };
  try {
    body = await request.json();
  } catch {
    return error("JSON inválido.", 400);
  }

  const imagen =
    typeof body.imagen === "string"
      ? body.imagen.replace(/^data:[^,]+,/, "").replace(/\s/g, "")
      : "";
  if (!imagen) return error("Manda una foto de tu cara.", 400);
  if (imagen.length > MAX_IMAGEN || !BASE64.test(imagen))
    return error("La foto es demasiado grande o no es válida.", 413);
  const preferencia = PREFERENCIAS.includes(body.preferencia as Preferencia)
    ? (body.preferencia as Preferencia)
    : undefined;

  try {
    if ((await reservarUso(usuario.id)) === null)
      return error(`Llegaste al límite de ${LIMITE_DIARIO_IA} usos de IA por hoy.`, 429);
    // Si la IA falla (lanza) el uso se devuelve: no se cobra el intento
    const resultado = await conUsoReservado(
      () => devolverUso(usuario.id),
      () => analizarRostro({ imagen, preferencia }),
    );
    return json(resultado);
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error analizando rostro:", e);
    return error("Error inesperado analizando tu rostro.", 500);
  }
}
