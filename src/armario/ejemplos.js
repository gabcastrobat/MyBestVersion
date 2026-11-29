// Armario de ejemplo (sin fotos) para probar el módulo antes de fotografiar
// la ropa real. Se marcan con `ejemplo: true` y se quitan con un toque.

const P = (tipo, subtipo, hex, extra = {}) => ({
  tipo,
  subtipo,
  colores: [{ hex, proporcion: 1 }],
  colorPrincipal: hex,
  ejemplo: true,
  ...extra,
});

export const PRENDAS_EJEMPLO = [
  P("SUPERIOR", "camiseta", "#F5F0E6", { nombre: "Camiseta blanca" }),
  P("SUPERIOR", "camiseta", "#1C1C1C", { nombre: "Camiseta negra" }),
  P("SUPERIOR", "camisa", "#9CC3E6", { nombre: "Camisa celeste", patron: "RAYAS", colores: [{ hex: "#9CC3E6", proporcion: 0.7 }, { hex: "#FFFFFF", proporcion: 0.3 }] }),
  P("SUPERIOR", "buzo", "#800020", { nombre: "Buzo vino" }),
  P("SUPERIOR", "hoodie", "#6B6B47", { nombre: "Hoodie oliva" }),
  P("SUPERIOR", "blusa", "#F48FB1", { nombre: "Blusa rosa" }),
  P("INFERIOR", "jean", "#2F4A7A", { nombre: "Jean azul" }),
  P("INFERIOR", "tela", "#C19A6B", { nombre: "Pantalón camel" }),
  P("INFERIOR", "jogger", "#5C5C5C", { nombre: "Jogger gris" }),
  P("FALDA", "midi", "#3B5323", { nombre: "Falda midi verde" }),
  P("VESTIDO", "midi", "#1B2A49", { nombre: "Vestido azul noche" }),
  P("EXTERIOR", "jean", "#5B7DB1", { nombre: "Chaqueta jean" }),
  P("EXTERIOR", "impermeable", "#FFC107", { nombre: "Impermeable mostaza" }),
  P("EXTERIOR", "abrigo", "#4E3524", { nombre: "Abrigo café", patron: "CUADROS", colores: [{ hex: "#4E3524", proporcion: 0.7 }, { hex: "#C19A6B", proporcion: 0.3 }] }),
  P("CALZADO", "tenis", "#FFFFFF", { nombre: "Tenis blancos" }),
  P("CALZADO", "botas", "#4E3524", { nombre: "Botas café" }),
  P("CALZADO", "sandalias", "#C19A6B", { nombre: "Sandalias" }),
  P("ACCESORIO", "bufanda", "#C62828", { nombre: "Bufanda roja" }),
  P("ACCESORIO", "gorra", "#1C1C1C", { nombre: "Gorra negra" }),
];
