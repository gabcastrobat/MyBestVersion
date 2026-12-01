import Anthropic from "@anthropic-ai/sdk";
import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";

// Analiza una comida con Claude: a partir de una foto y/o una descripción
// devuelve los alimentos con calorías y macros estimados, más un consejo corto
// del cuy (amable, sin culpa).
//
//   POST /api/comida/analizar
//   { imagen?: base64 JPEG, texto?: string, momento?: string, restante?: number }
//   → { es_comida, nombre, items: [...], consejo, confianza }
//
// Requiere sesión y tiene un tope diario por usuario (cada análisis cuesta).

const LIMITE_DIARIO = 40;
const MAX_IMAGEN = 2_000_000; // caracteres base64 (~1,5 MB)
const MAX_TEXTO = 500;

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["es_comida", "nombre", "items", "consejo", "confianza"],
  properties: {
    es_comida: { type: "boolean" },
    nombre: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["nombre", "porcion", "calorias", "proteina", "carbohidratos", "grasa", "fibra"],
        properties: {
          nombre: { type: "string" },
          porcion: { type: "string" },
          calorias: { type: "number" },
          proteina: { type: "number" },
          carbohidratos: { type: "number" },
          grasa: { type: "number" },
          fibra: { type: "number" },
        },
      },
    },
    consejo: { type: "string" },
    confianza: { type: "string", enum: ["alta", "media", "baja"] },
  },
} as const;

const SISTEMA = `Eres el nutricionista de MyBestVersion, una app de hábitos cuya mascota es un cuy entrenador.
Recibes una foto de comida y/o una descripción en español y estimas su contenido nutricional.

Reglas:
- Separa el plato en sus alimentos visibles o mencionados. Para cada uno da una porción realista en palabras simples ("1 taza", "2 rebanadas", "150 g") y estima calorías (kcal), proteína, carbohidratos, grasa y fibra en gramos para ESA porción.
- Si la descripción da cantidades, úsalas. Si no, asume una porción típica de Latinoamérica.
- Considera aceites, salsas y bebidas visibles: suelen olvidarse.
- "nombre" es un título corto del plato completo (máx. 5 palabras), en español.
- "consejo": una o dos frases cálidas, en español, en la voz del cuy. Nada de culpa ni de etiquetar comidas como buenas o malas. Puede sugerir un complemento (proteína, verduras, agua) o celebrar algo del plato. Si recibes calorías restantes del día, puedes tenerlas en cuenta con tacto.
- "confianza": "baja" si la foto es borrosa, la porción es ambigua o hay alimentos ocultos.
- Si la imagen no muestra comida ni bebida, responde es_comida=false, items vacío y un consejo amable pidiendo otra foto.`;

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
  if (!process.env.ANTHROPIC_API_KEY) {
    return error("El análisis con IA no está configurado en el servidor.", 503);
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await request.json();
  } catch {
    return error("JSON inválido.", 400);
  }
  const imagen = typeof cuerpo.imagen === "string" ? cuerpo.imagen.replace(/^data:[^,]+,/, "") : "";
  const texto = typeof cuerpo.texto === "string" ? cuerpo.texto.trim().slice(0, MAX_TEXTO) : "";
  const momento = typeof cuerpo.momento === "string" ? cuerpo.momento.slice(0, 20) : "";
  const restante = Number.isFinite(cuerpo.restante) ? Math.round(cuerpo.restante as number) : null;

  if (!imagen && !texto) return error("Envía una foto o una descripción.", 400);
  if (imagen.length > MAX_IMAGEN) return error("La foto es demasiado grande.", 413);
  if (imagen && !/^[A-Za-z0-9+/=]+$/.test(imagen)) return error("La foto no es válida.", 400);

  if ((await contarUso(usuario.id)) > LIMITE_DIARIO) {
    return error(`Llegaste al límite de ${LIMITE_DIARIO} análisis por hoy. Puedes registrar a mano.`, 429);
  }

  const contenido: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (imagen) {
    contenido.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: imagen } });
  }
  const contexto = [
    texto ? `Descripción: ${texto}` : "Analiza la comida de la foto.",
    momento ? `Momento del día: ${momento}.` : "",
    restante != null ? `Calorías que le quedan hoy: ${restante} kcal.` : "",
  ]
    .filter(Boolean)
    .join("\n");
  contenido.push({ type: "text", text: contexto });

  const client = new Anthropic();
  try {
    const respuesta = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SISTEMA,
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: ESQUEMA },
      },
      messages: [{ role: "user", content: contenido }],
    });

    if (respuesta.stop_reason === "refusal") {
      return error("No pude analizar esa imagen. Prueba con otra foto o descríbela.", 422);
    }
    const bloque = respuesta.content.find((b) => b.type === "text");
    if (!bloque || bloque.type !== "text") return error("La IA no devolvió un resultado.", 502);
    return Response.json(JSON.parse(bloque.text));
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) {
      return error("Hay mucha demanda ahora. Intenta en un minuto.", 503);
    }
    if (e instanceof Anthropic.APIError) {
      console.log("Claude:", e.status, e.message);
      return error("El servicio de IA falló. Intenta de nuevo.", 502);
    }
    console.log("Analizar comida:", (e as Error)?.message);
    return error("No se pudo analizar la comida.", 500);
  }
}
