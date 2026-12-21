import { json } from "../../../src/server/http";
import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { faltaAutorizacion, tieneAutorizacion } from "../../../src/server/legal";
import { analizarComida, ErrorIA } from "../../../src/server/gemini";
import {
  conUsoReservado,
  devolverUso,
  LIMITE_DIARIO_IA as LIMITE_DIARIO,
  reservarUso,
} from "../../../src/server/usoIa";

// POST /api/comida/analizar { imagen?: base64 JPEG, texto?: string }
//   → { esComida, nombre, items: [{ nombre, porcion, calorias, proteina, carbohidratos, grasa }], nota }
// Solo con sesión iniciada: así nadie más gasta la cuota de la API key.
// Además hay un tope de usos de IA por persona al día (src/server/usoIa.ts);
// solo cuentan los análisis que salieron bien.

const MAX_IMAGEN = 2_000_000; // ~1,5 MB de JPEG en base64 (la app manda ~150 KB)
const MAX_TEXTO = 500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  // Salud (comidas) y fotos de la cara: datos sensibles, art. 6 Ley 1581
  if (!(await tieneAutorizacion(usuario.id, "sensibles"))) return faltaAutorizacion("sensibles");

  let body: { imagen?: unknown; texto?: unknown };
  try {
    body = await request.json();
  } catch {
    return error("JSON inválido.", 400);
  }

  const imagen =
    typeof body.imagen === "string"
      ? body.imagen.replace(/^data:[^,]+,/, "").replace(/\s/g, "")
      : undefined;
  const texto = typeof body.texto === "string" ? body.texto.trim() : undefined;
  if (!imagen && !texto)
    return error("Manda una foto o una descripción de la comida.", 400);
  if (imagen && (imagen.length > MAX_IMAGEN || !BASE64.test(imagen))) {
    return error("La foto es demasiado grande o no es válida.", 413);
  }
  if (texto && texto.length > MAX_TEXTO)
    return error(`Describe la comida en menos de ${MAX_TEXTO} letras.`, 400);

  try {
    if ((await reservarUso(usuario.id)) === null) {
      return error(
        `Llegaste al límite de ${LIMITE_DIARIO} análisis por hoy. Puedes registrar la comida a mano.`,
        429,
      );
    }
    // Si la IA falla (lanza) el uso se devuelve: no se cobra el intento
    const resultado = await conUsoReservado(
      () => devolverUso(usuario.id),
      () => analizarComida({ imagen, texto }),
    );
    return json(resultado);
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error analizando comida:", e);
    return error("Error inesperado analizando la comida.", 500);
  }
}
