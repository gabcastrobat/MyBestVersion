import PALETAS_JSON from "./paletas.json";

// Test de colorimetría (§8.5): 8 preguntas → 3 ejes → la más cercana de las
// 12 subpaletas. Ejes: temperatura (-1 frío … +1 cálido),
// profundidad (-1 claro … +1 oscuro) e intensidad (-1 suave … +1 brillante).
// Es un punto de partida editable, no un diagnóstico profesional.

export const PALETAS = PALETAS_JSON.paletas.map((p) => ({
  ...p,
  id: `${p.estacion}_${p.subtipo}`,
}));

export function paletaPorId(id) {
  return PALETAS.find((p) => p.id === id) || null;
}

// Perfil de cada subpaleta en los 3 ejes
const PERFILES = {
  INVIERNO_PROFUNDO: [-0.5, 1, 0.3],
  INVIERNO_FRIO: [-1, 0.3, 0.3],
  INVIERNO_BRILLANTE: [-0.5, 0.3, 1],
  VERANO_CLARO: [-0.5, -1, -0.2],
  VERANO_FRIO: [-1, -0.2, -0.3],
  VERANO_SUAVE: [-0.5, 0, -1],
  OTONO_SUAVE: [0.5, 0, -1],
  OTONO_CALIDO: [1, 0.2, -0.3],
  OTONO_PROFUNDO: [0.5, 1, -0.2],
  PRIMAVERA_CLARO: [0.5, -1, 0.2],
  PRIMAVERA_CALIDO: [1, -0.2, 0.3],
  PRIMAVERA_BRILLANTE: [0.5, -0.2, 1],
};

// Cada opción suma a [temperatura, profundidad, intensidad]
export const PREGUNTAS = [
  {
    id: "venas",
    titulo: "Mira las venas de tu muñeca con luz de día",
    ayuda: "¿De qué color se ven?",
    opciones: [
      { texto: "Verdosas", muestra: "#5E7F4F", v: [1, 0, 0] },
      { texto: "Azules o moradas", muestra: "#4B5FA8", v: [-1, 0, 0] },
      { texto: "No sé / ambas", muestra: "#6F7389", v: [0, 0, 0] },
    ],
  },
  {
    id: "metal",
    titulo: "¿Qué joyería te ilumina más la cara?",
    opciones: [
      { texto: "Dorada", muestra: "#D4AF37", v: [1, 0, 0] },
      { texto: "Plateada", muestra: "#C0C0C8", v: [-1, 0, 0] },
      { texto: "Las dos me van", muestra: "#C9B98A", v: [0, 0, 0] },
    ],
  },
  {
    id: "sol",
    titulo: "Cuando te da el sol…",
    opciones: [
      { texto: "Me bronceo fácil", muestra: "#A0673F", v: [0.5, 0.3, 0] },
      { texto: "Me quemo y casi no me bronceo", muestra: "#E9A3A0", v: [-0.5, -0.5, 0] },
      { texto: "Primero me quemo, luego me bronceo", muestra: "#C98E73", v: [0, 0, 0] },
    ],
  },
  {
    id: "piel",
    titulo: "Tu tono de piel",
    opciones: [
      { texto: "Muy clara", muestra: "#F6E0D2", v: [0, -1, 0] },
      { texto: "Clara", muestra: "#EBC6A8", v: [0, -0.5, 0] },
      { texto: "Media", muestra: "#C99A72", v: [0, 0, 0] },
      { texto: "Morena", muestra: "#9A6845", v: [0, 0.6, 0] },
      { texto: "Oscura", muestra: "#5C3A24", v: [0, 1, 0] },
    ],
  },
  {
    id: "cabello",
    titulo: "Color natural de tu cabello",
    opciones: [
      { texto: "Rubio claro", muestra: "#E6CE8F", v: [0, -1, 0] },
      { texto: "Rubio oscuro", muestra: "#B08D57", v: [0, -0.4, -0.3] },
      { texto: "Castaño", muestra: "#7A5230", v: [0, 0.3, 0] },
      { texto: "Castaño oscuro", muestra: "#4A3020", v: [0, 0.7, 0] },
      { texto: "Negro", muestra: "#16110E", v: [-0.2, 1, 0.3] },
      { texto: "Pelirrojo", muestra: "#A5412A", v: [1, 0, 0.2] },
    ],
  },
  {
    id: "ojos",
    titulo: "Color de tus ojos",
    opciones: [
      { texto: "Azul o gris", muestra: "#7393B3", v: [-0.5, -0.7, 0] },
      { texto: "Verde", muestra: "#6B8E4E", v: [0.3, -0.3, 0] },
      { texto: "Miel / avellana", muestra: "#A87835", v: [0.7, 0, 0] },
      { texto: "Café claro", muestra: "#8A5A35", v: [0.3, 0.3, 0] },
      { texto: "Café oscuro", muestra: "#4A2E1C", v: [0, 0.8, 0] },
      { texto: "Casi negros", muestra: "#1E1512", v: [0, 1, 0.3] },
    ],
  },
  {
    id: "blanco",
    titulo: "¿Con cuál blanco te ves mejor?",
    opciones: [
      { texto: "Blanco puro", muestra: "#FFFFFF", v: [-0.7, 0, 0.5] },
      { texto: "Blanco marfil", muestra: "#F3E9D2", v: [0.7, 0, -0.2] },
    ],
  },
  {
    id: "intensidad",
    titulo: "¿Qué colores te hacen ver con más vida?",
    opciones: [
      { texto: "Vivos e intensos", muestra: "#E4002B", v: [0, 0, 1] },
      { texto: "Suaves y empolvados", muestra: "#B497A7", v: [0, 0, -1] },
      { texto: "Ni idea", muestra: "#8E8E8E", v: [0, 0, 0] },
    ],
  },
];

/**
 * @param {Object} respuestas - { [preguntaId]: índice de opción }
 * @returns {{ paleta, ejes: number[], alternativas }} la paleta más cercana
 */
export function calcularPaleta(respuestas) {
  const suma = [0, 0, 0];
  const cuenta = [0, 0, 0];
  PREGUNTAS.forEach((p) => {
    const i = respuestas[p.id];
    if (i == null) return;
    const v = p.opciones[i].v;
    v.forEach((x, d) => {
      suma[d] += x;
      if (x !== 0) cuenta[d]++;
    });
  });
  const ejes = suma.map((s, d) =>
    Math.max(-1, Math.min(1, cuenta[d] ? s / Math.max(1.5, cuenta[d]) : 0)),
  );
  // Contraste piel-cabello alto → más intensidad
  const piel = respuestas.piel;
  const cabello = respuestas.cabello;
  if (piel != null && cabello != null) {
    const dp = PREGUNTAS[3].opciones[piel].v[1];
    const dc = PREGUNTAS[4].opciones[cabello].v[1];
    if (Math.abs(dp - dc) >= 1.2) ejes[2] = Math.min(1, ejes[2] + 0.4);
  }
  const ranking = Object.entries(PERFILES)
    .map(([id, perfil]) => ({
      id,
      d:
        (perfil[0] - ejes[0]) ** 2 * 1.3 +
        (perfil[1] - ejes[1]) ** 2 +
        (perfil[2] - ejes[2]) ** 2,
    }))
    .sort((a, b) => a.d - b.d);
  return {
    paleta: paletaPorId(ranking[0].id),
    ejes,
    alternativas: ranking.slice(1, 3).map((r) => paletaPorId(r.id)),
  };
}

export function describirEjes(ejes) {
  const [t, p, i] = ejes;
  const temp = t > 0.25 ? "subtono cálido" : t < -0.25 ? "subtono frío" : "subtono neutro";
  const prof = p > 0.3 ? "rasgos profundos" : p < -0.3 ? "rasgos claros" : "profundidad media";
  const int = i > 0.3 ? "colores brillantes" : i < -0.3 ? "colores suaves" : "intensidad media";
  return `${temp} · ${prof} · ${int}`;
}
