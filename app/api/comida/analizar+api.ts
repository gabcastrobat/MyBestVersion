import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";
import { analizarComida, ErrorIA } from "../../../src/server/gemini";

// POST /api/comida/analizar { imagen?: base64 JPEG, texto?: string }
//   → { esComida, nombre, items: [{ nombre, porcion, calorias, proteina, carbohidratos, grasa }], nota }
// Solo con sesión iniciada: así nadie más gasta la cuota de la API key.
// Además hay un tope de análisis por persona al día (tabla uso_ia).

const LIMITE_DIARIO = 40;

const MAX_IMAGEN = 2_000_000; // ~1,5 MB de JPEG en base64 (la app manda ~150 KB)
const MAX_TEXTO = 500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Suma un uso de hoy y devuelve cuántos lleva (incluido este). */
async function contarUso(usuarioId: string) {
  const filas = (await sql()`
    insert into uso_ia (usuario_id, fecha, usos)
    values (${usuarioId}, current_date, 1)
    on conflict (usuario_id, fecha) do update set usos = uso_ia.usos + 1
    returning usos
  `) as { usos: number }[];
  return filas[0]?.usos ?? 1;
}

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
    if ((await contarUso(usuario.id)) > LIMITE_DIARIO) {
      return error(
        `Llegaste al límite de ${LIMITE_DIARIO} análisis por hoy. Puedes registrar la comida a mano.`,
        429,
      );
    }
    return Response.json(await analizarComida({ imagen, texto }));
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error analizando comida:", e);
    return error("Error inesperado analizando la comida.", 500);
  }
}
