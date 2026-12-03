// Escalas de diseño compartidas. Usarlas en vez de números sueltos hace que
// las pantallas se vean de la misma familia (y cambiarlas es en un lugar).
//
//   import { espacio, radio, tipo } from "../constants/tema";
//   padding: espacio.md, borderRadius: radio.tarjeta, ...tipo.titulo

export const espacio = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radio = {
  chico: 8,
  control: 10, // campos y botones pequeños
  tarjeta: 14,
  hoja: 24, // bottom sheets
  pastilla: 999,
};

// Tipografía: tamaño + peso. Se esparce en el estilo: { ...tipo.titulo }
export const tipo = {
  grande: { fontSize: 26, fontWeight: "700" },
  titulo: { fontSize: 18, fontWeight: "700" },
  subtitulo: { fontSize: 15, fontWeight: "600" },
  cuerpo: { fontSize: 14, fontWeight: "400" },
  pie: { fontSize: 12, fontWeight: "400" },
  etiqueta: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
};
