import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";
import { analizarComida, ErrorIA } from "../../../src/server/gemini";

// POST /api/comida/analizar { imagen?: base64 JPEG, texto?: string }
//   → { esComida, nombre, items: [{ nombre, porcion, calorias, proteina, carbohidratos, grasa }], nota }
// Solo con sesión iniciada: así nadie más gasta la cuota de la API key.
// Además hay un tope de análisis por persona al día (tabla uso_ia); solo
// cuentan los análisis que salieron bien.

const LIMITE_DIARIO = 40;

const MAX_IMAGEN = 2_000_000; // ~1,5 MB de JPEG en base64 (la app manda ~150 KB)
const MAX_TEXTO = 500;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// El "día" del tope es el de Colombia/Perú (UTC-5, sin horario de verano):
// con current_date (UTC) el contador se reiniciaba a las 7 de la noche.
const HOY_LOCAL = "(now() at time zone 'America/Bogota')::date";

/** Análisis que ya hizo hoy (solo cuentan los que salieron bien). */
async function usosDeHoy(usuarioId: string) {
  const filas = (await sql().query(
    `select usos from uso_ia where usuario_id = $1 and fecha = ${HOY_LOCAL}`,
    [usuarioId],
  )) as { usos: number }[];
  return filas[0]?.usos ?? 0;
}

/** Suma un uso de hoy. Se llama DESPUÉS de un análisis exitoso. */
async function contarUso(usuarioId: string) {
  await sql().query(
    `insert into uso_ia (usuario_id, fecha, usos)
     values ($1, ${HOY_LOCAL}, 1)
     on conflict (usuario_id, fecha) do update set usos = uso_ia.usos + 1`,
    [usuarioId],
  );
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
    if ((await usosDeHoy(usuario.id)) >= LIMITE_DIARIO) {
      return error(
        `Llegaste al límite de ${LIMITE_DIARIO} análisis por hoy. Puedes registrar la comida a mano.`,
        429,
      );
    }
    const resultado = await analizarComida({ imagen, texto });
    // Si la IA falla (lanza) no se cobra el intento
    await contarUso(usuario.id);
    return Response.json(resultado);
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error analizando comida:", e);
    return error("Error inesperado analizando la comida.", 500);
  }
}
