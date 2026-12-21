// Probador de cortes de pelo. SOLO servidor (usa la API key de Gemini).
//   1. analizarRostro: lee la selfie → forma de la cara, rasgos, cabello y
//      cortes que le favorecen (y cuáles evitar), con el porqué.
//   2. probarCorte: edita la selfie cambiando SOLO el pelo por el corte pedido.
//      APAGADO salvo CORTES_FOTOS_IA=1 (ver app/api/cortes/probar+api.ts).

import { editarImagen, pedirJson } from "./gemini";

export const FORMAS = [
  "ovalado",
  "redondo",
  "cuadrado",
  "rectangular",
  "corazon",
  "diamante",
  "triangular",
] as const;
export type Forma = (typeof FORMAS)[number];

export const PREFERENCIAS = ["corto", "medio", "largo"] as const;
export type Preferencia = (typeof PREFERENCIAS)[number];

export type CorteSugerido = {
  nombre: string;
  porque: string;
  /** Descripción concreta del corte (largo, lados, textura): la usa el generador */
  detalle: string;
};

export type AnalisisRostro = {
  esRostro: boolean;
  problemaFoto: string;
  forma: Forma | null;
  explicacionForma: string;
  rasgos: string[];
  cabello: string;
  recomendados: CorteSugerido[];
  evitar: { nombre: string; porque: string }[];
  consejo: string;
};

const INSTRUCCIONES = `Eres estilista y barbero experto en visagismo (elegir cortes según la forma de la cara).
Responde SIEMPRE en español, con tono cercano y positivo. Nunca opines sobre si la persona es atractiva o no.
Analiza la foto:
- esRostro=false si no hay exactamente UNA cara humana visible y razonablemente de frente;
  en ese caso explica en "problemaFoto" qué falla (ej: "la cara está de perfil", "hay dos personas")
  y deja lo demás vacío.
- "forma": la forma de la cara (ovalado, redondo, cuadrado, rectangular, corazon, diamante, triangular),
  mirando proporción largo/ancho, frente, pómulos y mandíbula. "explicacionForma": 1 frase de por qué.
- "rasgos": 2 a 4 rasgos que influyen en el corte (ej: "Frente amplia", "Mandíbula marcada").
- "cabello": tipo, largo actual y densidad del pelo (ej: "Ondulado, largo medio, abundante").
  Si no se ve bien (gorra, capucha), dilo.
- "recomendados": 5 cortes que le favorezcan Y que su tipo de pelo permita. Varía largos y estilos,
  en línea con el estilo que se ve en la foto. "porque" = 1 frase ligada a SU cara
  (ej: "Da altura arriba y alarga tu cara redonda"). "detalle" = descripción concreta para un
  peluquero: largo arriba y a los lados, degradado o no, flequillo, textura, cómo se peina.
- "evitar": 2 o 3 cortes que no le van, con el porqué.
- "consejo": un tip corto de peinado o producto para su tipo de pelo.`;

const ESQUEMA = {
  type: "OBJECT",
  properties: {
    esRostro: { type: "BOOLEAN" },
    problemaFoto: { type: "STRING" },
    forma: { type: "STRING", enum: [...FORMAS] },
    explicacionForma: { type: "STRING" },
    rasgos: { type: "ARRAY", items: { type: "STRING" } },
    cabello: { type: "STRING" },
    recomendados: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          nombre: { type: "STRING" },
          porque: { type: "STRING" },
          detalle: { type: "STRING" },
        },
        required: ["nombre", "porque", "detalle"],
      },
    },
    evitar: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          nombre: { type: "STRING" },
          porque: { type: "STRING" },
        },
        required: ["nombre", "porque"],
      },
    },
    consejo: { type: "STRING" },
  },
  required: ["esRostro", "problemaFoto", "rasgos", "cabello", "recomendados", "evitar", "consejo"],
};

const texto = (v: unknown, max: number) =>
  String(v ?? "").trim().slice(0, max);

// La IA puede inventar campos o pasarse de largo: se limpia todo
function limpiar(crudo: any): AnalisisRostro {
  const forma = FORMAS.includes(crudo?.forma) ? (crudo.forma as Forma) : null;
  const recomendados: CorteSugerido[] = Array.isArray(crudo?.recomendados)
    ? crudo.recomendados
        .slice(0, 6)
        .map((c: any) => ({
          nombre: texto(c?.nombre, 60),
          porque: texto(c?.porque, 200),
          detalle: texto(c?.detalle, 300),
        }))
        .filter((c: CorteSugerido) => c.nombre)
    : [];
  const esRostro = crudo?.esRostro === true && recomendados.length > 0;
  return {
    esRostro,
    problemaFoto: esRostro
      ? ""
      : texto(crudo?.problemaFoto, 200) ||
        "No encontré una cara clara en la foto.",
    forma,
    explicacionForma: texto(crudo?.explicacionForma, 200),
    rasgos: Array.isArray(crudo?.rasgos)
      ? crudo.rasgos.slice(0, 4).map((r: unknown) => texto(r, 60)).filter(Boolean)
      : [],
    cabello: texto(crudo?.cabello, 120),
    recomendados,
    evitar: Array.isArray(crudo?.evitar)
      ? crudo.evitar
          .slice(0, 3)
          .map((c: any) => ({ nombre: texto(c?.nombre, 60), porque: texto(c?.porque, 200) }))
          .filter((c: { nombre: string }) => c.nombre)
      : [],
    consejo: texto(crudo?.consejo, 300),
  };
}

const LARGOS: Record<Preferencia, string> = {
  corto: "La persona quiere cortes CORTOS.",
  medio: "La persona quiere cortes de largo MEDIO.",
  largo: "La persona quiere llevar el pelo LARGO.",
};

/** Analiza la selfie (JPEG en base64, sin el prefijo data:). */
export async function analizarRostro({
  imagen,
  preferencia,
}: {
  imagen: string;
  preferencia?: Preferencia;
}): Promise<AnalisisRostro> {
  const crudo = await pedirJson({
    instrucciones: INSTRUCCIONES,
    parts: [
      { inline_data: { mime_type: "image/jpeg", data: imagen } },
      {
        text: `Analiza mi cara y recomiéndame cortes. ${preferencia ? LARGOS[preferencia] : ""}`,
      },
    ],
    esquema: ESQUEMA,
    temperatura: 0.4,
    queHacia: "analizar tu rostro",
  });
  return limpiar(crudo);
}

/**
 * Instrucción para el modelo de imágenes. Va en inglés (lo siguen mejor);
 * el corte pedido se cita tal cual, aunque venga en español.
 */
export function instruccionCorte(corte: string, detalle?: string) {
  return [
    `Edit this photo: change ONLY the person's haircut and hairstyle to: "${corte}".`,
    detalle ? `Haircut details: ${detalle}` : "",
    "Keep the person's identity exactly the same: same face shape, facial features, eyes, nose, mouth, skin tone, age, expression, facial hair, glasses and makeup.",
    "Keep the same hair color unless the requested haircut explicitly asks for another color.",
    "Do not change the clothing, background, lighting, pose, camera angle or framing.",
    "The new hair must look natural and match the person's real hair texture and hairline, as if it were a real photo taken right after a visit to the barber or salon.",
    "Photorealistic, no illustration, no text, no watermark.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * ¿Está prendido el probador de fotos? Los modelos de imágenes de Gemini no
 * tienen capa gratis: se prende a mano al activar la facturación.
 */
export const fotosIaActivas = () => process.env.CORTES_FOTOS_IA === "1";

/** Genera la foto con el corte. Devuelve la imagen en base64 y su tipo. */
export function probarCorte({
  imagen,
  corte,
  detalle,
}: {
  imagen: string;
  corte: string;
  detalle?: string;
}) {
  return editarImagen({
    imagen,
    instruccion: instruccionCorte(corte, detalle),
    queHacia: "generar tu foto con ese corte",
  });
}
