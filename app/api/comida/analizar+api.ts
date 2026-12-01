import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { analizarComida, ErrorIA } from "../../../src/server/gemini";

// POST /api/comida/analizar { imagen?: base64 JPEG, texto?: string }
//   → { esComida, nombre, items: [{ nombre, porcion, calorias, proteina, carbohidratos, grasa }], nota }
// Solo con sesión iniciada: así nadie más gasta la cuota de la API key.

const MAX_IMAGEN = 2_000_000; // ~1,5 MB de JPEG en base64 (la app manda ~150 KB)
const MAX_TEXTO = 500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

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
    return Response.json(await analizarComida({ imagen, texto }));
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error analizando comida:", e);
    return error("Error inesperado analizando la comida.", 500);
  }
}
