// Llamadas a Gemini (comida y resumen semanal). SOLO servidor: la API key nunca llega a la app.
//
// Variables de entorno (en .env.local y en EAS → production):
//   GEMINI_API_KEY  → https://aistudio.google.com/apikey
//   GEMINI_MODEL    → opcional; por defecto MODELO_POR_DEFECTO
//   GEMINI_IMAGE_MODEL → opcional; modelo que EDITA fotos (probador de cortes),
//                        por defecto MODELO_IMAGEN_POR_DEFECTO

const MODELO_POR_DEFECTO = "gemini-3.5-flash-lite";
// "Nano Banana 2": edita fotos conservando la cara. Si sale caro, prueba
// gemini-3.1-flash-lite-image (más barato, algo menos fiel a la persona).
const MODELO_IMAGEN_POR_DEFECTO = "gemini-3.1-flash-image";
export const modeloImagen = () =>
  process.env.GEMINI_IMAGE_MODEL || MODELO_IMAGEN_POR_DEFECTO;
const URL_API = "https://generativelanguage.googleapis.com/v1beta/models";

export type ItemComida = {
  nombre: string;
  porcion: string;
  calorias: number;
  proteina: number;
  carbohidratos: number;
  grasa: number;
};

export type Analisis = {
  esComida: boolean;
  nombre: string;
  items: ItemComida[];
  nota: string;
};

const INSTRUCCIONES = `Eres un nutricionista que estima calorías y macronutrientes de comidas.
Responde SIEMPRE en español.
- Separa la comida en sus alimentos principales (máximo 8).
- Para cada alimento estima la porción que se ve o se describe (en gramos, unidades o tazas),
  sus calorías (kcal) y sus gramos de proteína, carbohidratos y grasa.
- Usa porciones y recetas típicas de Colombia y Latinoamérica cuando aplique
  (arepa, bandeja paisa, empanada, patacón, ajiaco, etc.).
- Si la porción no es clara, elige la más común y dilo en "nota".
- "nombre" es un nombre corto para toda la comida (ej: "Arroz con pollo y ensalada").
- Si la imagen o el texto NO es comida, pon esComida=false e items vacío.
- No juzgues la comida como buena o mala.`;

// Esquema de la respuesta (subconjunto de OpenAPI que acepta Gemini)
const ESQUEMA = {
  type: "OBJECT",
  properties: {
    esComida: { type: "BOOLEAN" },
    nombre: { type: "STRING" },
    nota: { type: "STRING" },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          nombre: { type: "STRING" },
          porcion: { type: "STRING" },
          calorias: { type: "NUMBER" },
          proteina: { type: "NUMBER" },
          carbohidratos: { type: "NUMBER" },
          grasa: { type: "NUMBER" },
        },
        required: [
          "nombre",
          "porcion",
          "calorias",
          "proteina",
          "carbohidratos",
          "grasa",
        ],
      },
    },
  },
  required: ["esComida", "nombre", "items", "nota"],
};

export class ErrorIA extends Error {
  constructor(
    mensaje: string,
    public status: number,
  ) {
    super(mensaje);
  }
}

/**
 * Traduce los errores de configuración de Gemini (clave mala, modelo que no
 * existe, país no soportado) a algo que se entienda. Los errores pasajeros
 * devuelven null y se muestra el "intenta otra vez" de siempre.
 */
function causaDeError(
  status: number,
  detalle: string,
  modelo = process.env.GEMINI_MODEL || MODELO_POR_DEFECTO,
): string | null {
  const texto = detalle.toLowerCase();
  if (texto.includes("api_key_invalid") || texto.includes("api key not valid"))
    return "la clave GEMINI_API_KEY del servidor no es válida.";
  if (texto.includes("location is not supported"))
    return "Gemini no está disponible en la región del servidor.";
  if (status === 404)
    return `el modelo "${modelo}" no existe (revisa ${modelo === modeloImagen() ? "GEMINI_IMAGE_MODEL" : "GEMINI_MODEL"}).`;
  if (status === 403)
    return "la clave de Gemini no tiene permiso (¿API desactivada o clave restringida?).";
  return null;
}

/**
 * Gemini responde 429 por tres cosas distintas y solo una se arregla
 * esperando un minuto:
 *  - "limit: 0": ese modelo no tiene cuota gratis (pasa con los de imágenes)
 *    → hay que activar la facturación o cambiar de modelo.
 *  - cuota "PerDay": se acabó la cuota diaria del proyecto → mañana.
 *  - el resto: límite por minuto → usa el retryDelay que manda Gemini.
 * Siempre deja el detalle en el log para poder revisarlo.
 */
function errorPorCuota(detalle: string, modelo: string): ErrorIA {
  console.log("Gemini respondió 429", modelo, detalle.slice(0, 800));
  const texto = detalle.toLowerCase();
  if (/limit:\s*0\b/.test(texto))
    return new ErrorIA(
      `El modelo "${modelo}" no tiene cuota gratis en Gemini: activa la facturación del proyecto en AI Studio${modelo === modeloImagen() ? " o cambia GEMINI_IMAGE_MODEL" : ""}.`,
      503,
    );
  if (texto.includes("perday"))
    return new ErrorIA(
      "Se acabó la cuota diaria de Gemini. Vuelve a intentar mañana.",
      429,
    );
  const espera = Number(/"retrydelay":\s*"(\d+)/.exec(texto)?.[1]);
  return new ErrorIA(
    espera > 0
      ? `La IA está ocupada (límite de uso). Intenta en ${espera} segundos.`
      : "La IA está ocupada (límite de uso). Intenta en un minuto.",
    429,
  );
}

/**
 * Revisa la configuración de Gemini sin gastar cuota: consulta los datos del
 * modelo (no genera nada). No devuelve la clave, solo si funciona.
 */
export async function diagnosticarGemini(
  modelo = process.env.GEMINI_MODEL || MODELO_POR_DEFECTO,
) {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave)
    return { ok: false, modelo, problema: "Falta GEMINI_API_KEY en el servidor." };
  try {
    const res = await fetch(`${URL_API}/${encodeURIComponent(modelo)}`, {
      headers: { "x-goog-api-key": clave },
    });
    if (res.ok) return { ok: true, modelo, problema: null };
    const detalle = await res.text().catch(() => "");
    return {
      ok: false,
      modelo,
      problema:
        causaDeError(res.status, detalle, modelo) ??
        `Gemini respondió ${res.status}.`,
    };
  } catch {
    return { ok: false, modelo, problema: "El servidor no pudo contactar a Gemini." };
  }
}

const num = (v: unknown, max: number, dec = 0) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  const f = 10 ** dec;
  return Math.min(max, Math.round(n * f) / f);
};

// La IA puede inventar campos o números raros: se limpia todo antes de devolverlo
function limpiar(crudo: any): Analisis {
  const items: ItemComida[] = Array.isArray(crudo?.items)
    ? crudo.items.slice(0, 8).map((i: any) => ({
        nombre: String(i?.nombre ?? "Alimento").slice(0, 80),
        porcion: String(i?.porcion ?? "").slice(0, 40),
        calorias: num(i?.calorias, 5000),
        proteina: num(i?.proteina, 500, 1),
        carbohidratos: num(i?.carbohidratos, 800, 1),
        grasa: num(i?.grasa, 400, 1),
      }))
    : [];
  return {
    esComida: crudo?.esComida !== false && items.length > 0,
    nombre: String(crudo?.nombre ?? "").slice(0, 80),
    items,
    nota: String(crudo?.nota ?? "").slice(0, 300),
  };
}

/**
 * Llama a Gemini pidiendo una respuesta JSON con `esquema` y devuelve el
 * objeto ya parseado (sin limpiar: eso le toca a quien llama).
 */
export async function pedirJson({
  instrucciones,
  parts,
  esquema,
  temperatura = 0.2,
  queHacia = "analizar",
}: {
  instrucciones: string;
  parts: object[];
  esquema: object;
  temperatura?: number;
  queHacia?: string;
}): Promise<any> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave)
    throw new ErrorIA(
      "La IA no está configurada en el servidor.",
      503,
    );
  const modelo = process.env.GEMINI_MODEL || MODELO_POR_DEFECTO;

  let res: Response;
  try {
    res = await fetch(
      `${URL_API}/${encodeURIComponent(modelo)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": clave,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: instrucciones }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: esquema,
            temperature: temperatura,
          },
        }),
      },
    );
  } catch {
    throw new ErrorIA("No se pudo contactar el servicio de IA.", 502);
  }

  if (res.status === 429)
    throw errorPorCuota(await res.text().catch(() => ""), modelo);
  if (!res.ok) {
    const detalle = await res.text().catch(() => "");
    console.log("Gemini respondió", res.status, detalle.slice(0, 500));
    const causa = causaDeError(res.status, detalle);
    throw new ErrorIA(
      causa
        ? `La IA no pudo ${queHacia}: ${causa}`
        : `La IA no pudo ${queHacia}. Intenta otra vez.`,
      502,
    );
  }

  const datos: any = await res.json();
  const textoRespuesta: string =
    datos?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text ?? "")
      .join("") ?? "";
  try {
    return JSON.parse(textoRespuesta);
  } catch {
    throw new ErrorIA(
      "La IA respondió algo que no se pudo leer. Intenta otra vez.",
      502,
    );
  }
}

/**
 * Analiza una foto (JPEG en base64, sin el prefijo data:) y/o una descripción.
 */
export async function analizarComida({
  imagen,
  texto,
}: {
  imagen?: string;
  texto?: string;
}): Promise<Analisis> {
  const parts: object[] = [];
  if (imagen)
    parts.push({ inline_data: { mime_type: "image/jpeg", data: imagen } });
  parts.push({
    text: texto
      ? `Comida descrita por el usuario: "${texto}". ${imagen ? "Usa también la foto." : ""}`
      : "Analiza la comida de la foto.",
  });
  const crudo = await pedirJson({
    instrucciones: INSTRUCCIONES,
    parts,
    esquema: ESQUEMA,
    queHacia: "analizar la comida",
  });
  return limpiar(crudo);
}

/**
 * Edita una foto con el modelo de imágenes: manda la foto (JPEG base64) y la
 * instrucción, y devuelve la imagen nueva en base64 con su tipo.
 * Si el modelo no devuelve imagen (la bloqueó o solo contestó texto) lanza
 * ErrorIA con un mensaje entendible.
 */
export async function editarImagen({
  imagen,
  instruccion,
  queHacia = "generar la imagen",
}: {
  imagen: string;
  instruccion: string;
  queHacia?: string;
}): Promise<{ imagen: string; mime: string }> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave)
    throw new ErrorIA("La IA no está configurada en el servidor.", 503);
  const modelo = modeloImagen();

  let res: Response;
  try {
    res = await fetch(
      `${URL_API}/${encodeURIComponent(modelo)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": clave,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { inline_data: { mime_type: "image/jpeg", data: imagen } },
                { text: instruccion },
              ],
            },
          ],
          // TEXT además de IMAGE: algunos modelos rechazan "solo imagen".
          // Sin aspectRatio: al editar, el modelo respeta el de la foto.
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      },
    );
  } catch {
    throw new ErrorIA("No se pudo contactar el servicio de IA.", 502);
  }

  if (res.status === 429)
    throw errorPorCuota(await res.text().catch(() => ""), modelo);
  if (!res.ok) {
    const detalle = await res.text().catch(() => "");
    console.log("Gemini (imagen) respondió", res.status, detalle.slice(0, 500));
    const causa = causaDeError(res.status, detalle, modelo);
    throw new ErrorIA(
      causa
        ? `La IA no pudo ${queHacia}: ${causa}`
        : `La IA no pudo ${queHacia}. Intenta otra vez.`,
      502,
    );
  }

  const datos: any = await res.json();
  const candidato = datos?.candidates?.[0];
  const partes: any[] = candidato?.content?.parts ?? [];
  // La API REST responde en camelCase (inlineData); por si acaso, también snake_case
  const conImagen = partes.find((p) => (p?.inlineData ?? p?.inline_data)?.data);
  const img = conImagen?.inlineData ?? conImagen?.inline_data;
  if (img?.data) {
    return {
      imagen: String(img.data),
      mime: String(img.mimeType ?? img.mime_type ?? "image/png"),
    };
  }

  const motivo = String(
    candidato?.finishReason ?? datos?.promptFeedback?.blockReason ?? "",
  );
  console.log(
    "Gemini (imagen) no devolvió imagen:",
    motivo,
    partes.map((p) => p?.text ?? "").join(" ").slice(0, 300),
  );
  if (/SAFETY|BLOCK|PROHIBITED|RECITATION/i.test(motivo))
    throw new ErrorIA(
      `La IA no quiso ${queHacia} con esa foto. Prueba con otra (de frente, buena luz, sin más personas).`,
      422,
    );
  throw new ErrorIA(`La IA no pudo ${queHacia}. Intenta otra vez.`, 502);
}
