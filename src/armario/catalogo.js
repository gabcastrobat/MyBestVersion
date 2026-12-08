// Catálogo del Armario: tipos de prenda, subtipos (con sus valores por
// defecto), patrones, ánimos, ocasiones y temporadas de estilo.
// Ver C:\Proyectos\CarruselDeAtuendos\docs\PLAN_DESARROLLO.md §5 y §8.

// Acento del módulo (el resto de la app es monocromo).
export const ACENTO = "#C6A8FF";
export const ACENTO_2 = "#FF9E7A";

export const COLOR_MANIQUI = {
  GRIS: "#C8C1C2",
  BEIGE: "#B49786",
};

/**
 * capa: la usa el motor para saber qué combina con qué.
 *  BASE / MEDIA → superior · INFERIOR · PIEZA_UNICA (vestido) · EXTERIOR ·
 *  CALZADO · ACCESORIO
 * forma: cómo se dibuja sobre el maniquí.
 */
export const TIPOS = {
  SUPERIOR: {
    nombre: "Superior",
    plural: "Superiores",
    icono: "tshirt-crew-outline",
    subtipos: {
      camiseta: { nombre: "Camiseta", capa: "BASE", abrigo: 1, formalidad: 1, manga: "corta" },
      camisa: { nombre: "Camisa", capa: "BASE", abrigo: 2, formalidad: 3, manga: "larga", cuello: true },
      blusa: { nombre: "Blusa", capa: "BASE", abrigo: 1, formalidad: 3, manga: "corta" },
      polo: { nombre: "Polo", capa: "BASE", abrigo: 1, formalidad: 2, manga: "corta", cuello: true },
      top: { nombre: "Top / esqueleto", capa: "BASE", abrigo: 1, formalidad: 1, manga: "sin" },
      deportiva: { nombre: "Camiseta deportiva", capa: "BASE", abrigo: 1, formalidad: 1, manga: "corta", deportiva: true },
      buzo: { nombre: "Buzo / suéter", capa: "MEDIA", abrigo: 3, formalidad: 2, manga: "larga", comoda: true },
      hoodie: { nombre: "Hoodie", capa: "MEDIA", abrigo: 3, formalidad: 1, manga: "larga", comoda: true, capucha: true },
    },
  },
  INFERIOR: {
    nombre: "Inferior",
    plural: "Pantalones y shorts",
    icono: "human-male-height",
    subtipos: {
      jean: { nombre: "Jean", capa: "INFERIOR", abrigo: 2, formalidad: 2, largo: "largo", repetible: true },
      tela: { nombre: "Pantalón de tela", capa: "INFERIOR", abrigo: 2, formalidad: 4, largo: "largo" },
      jogger: { nombre: "Jogger / sudadera", capa: "INFERIOR", abrigo: 2, formalidad: 1, largo: "largo", deportiva: true, comoda: true },
      short: { nombre: "Short", capa: "INFERIOR", abrigo: 1, formalidad: 1, largo: "corto" },
      leggins: { nombre: "Leggins", capa: "INFERIOR", abrigo: 2, formalidad: 1, largo: "largo", ajustado: true, deportiva: true, comoda: true },
    },
  },
  FALDA: {
    nombre: "Falda",
    plural: "Faldas",
    icono: "triangle-outline",
    subtipos: {
      corta: { nombre: "Falda corta", capa: "INFERIOR", abrigo: 1, formalidad: 2, largo: "corto" },
      midi: { nombre: "Falda midi", capa: "INFERIOR", abrigo: 1, formalidad: 3, largo: "midi" },
      larga: { nombre: "Falda larga", capa: "INFERIOR", abrigo: 2, formalidad: 3, largo: "largo" },
    },
  },
  VESTIDO: {
    nombre: "Vestido",
    plural: "Vestidos",
    icono: "human-female",
    subtipos: {
      corto: { nombre: "Vestido corto", capa: "PIEZA_UNICA", abrigo: 1, formalidad: 3, largo: "corto", manga: "sin" },
      midi: { nombre: "Vestido midi", capa: "PIEZA_UNICA", abrigo: 2, formalidad: 4, largo: "midi", manga: "corta" },
      largo: { nombre: "Vestido largo", capa: "PIEZA_UNICA", abrigo: 2, formalidad: 4, largo: "largo", manga: "sin" },
    },
  },
  EXTERIOR: {
    nombre: "Chaqueta",
    plural: "Chaquetas y abrigos",
    icono: "hanger",
    subtipos: {
      jean: { nombre: "Chaqueta jean", capa: "EXTERIOR", abrigo: 2, formalidad: 2, largo: "corto" },
      blazer: { nombre: "Blazer", capa: "EXTERIOR", abrigo: 2, formalidad: 4, largo: "corto", estructurada: true },
      impermeable: { nombre: "Impermeable", capa: "EXTERIOR", abrigo: 3, formalidad: 2, largo: "corto", impermeable: true, capucha: true },
      cortavientos: { nombre: "Cortavientos", capa: "EXTERIOR", abrigo: 2, formalidad: 1, largo: "corto", deportiva: true, impermeable: true },
      cuero: { nombre: "Chaqueta de cuero", capa: "EXTERIOR", abrigo: 3, formalidad: 3, largo: "corto", estructurada: true },
      acolchada: { nombre: "Acolchada / puffer", capa: "EXTERIOR", abrigo: 5, formalidad: 1, largo: "corto", impermeable: true },
      abrigo: { nombre: "Abrigo largo", capa: "EXTERIOR", abrigo: 5, formalidad: 4, largo: "largo", estructurada: true },
    },
  },
  CALZADO: {
    nombre: "Calzado",
    plural: "Calzado",
    icono: "shoe-sneaker",
    subtipos: {
      tenis: { nombre: "Tenis", capa: "CALZADO", abrigo: 2, formalidad: 1, deportiva: true, comoda: true },
      botas: { nombre: "Botas", capa: "CALZADO", abrigo: 4, formalidad: 3, impermeable: true },
      formales: { nombre: "Zapatos formales", capa: "CALZADO", abrigo: 2, formalidad: 5 },
      mocasines: { nombre: "Mocasines", capa: "CALZADO", abrigo: 2, formalidad: 4 },
      tacones: { nombre: "Tacones", capa: "CALZADO", abrigo: 1, formalidad: 5 },
      sandalias: { nombre: "Sandalias", capa: "CALZADO", abrigo: 1, formalidad: 1, abierto: true },
    },
  },
  ACCESORIO: {
    nombre: "Accesorio",
    plural: "Accesorios",
    icono: "sunglasses",
    subtipos: {
      gorra: { nombre: "Gorra", capa: "ACCESORIO", abrigo: 1, formalidad: 1, anclaje: "cabeza", sol: true },
      sombrero: { nombre: "Sombrero", capa: "ACCESORIO", abrigo: 1, formalidad: 3, anclaje: "cabeza", sol: true },
      gafas: { nombre: "Gafas de sol", capa: "ACCESORIO", abrigo: 1, formalidad: 2, anclaje: "ojos", sol: true },
      bufanda: { nombre: "Bufanda", capa: "ACCESORIO", abrigo: 3, formalidad: 2, anclaje: "cuello", frio: true },
      bolso: { nombre: "Bolso", capa: "ACCESORIO", abrigo: 1, formalidad: 3, anclaje: "cadera" },
      morral: { nombre: "Morral", capa: "ACCESORIO", abrigo: 1, formalidad: 1, anclaje: "hombro" },
      reloj: { nombre: "Reloj / pulsera", capa: "ACCESORIO", abrigo: 1, formalidad: 3, anclaje: "muneca" },
    },
  },
};

export const ORDEN_TIPOS = [
  "SUPERIOR",
  "INFERIOR",
  "FALDA",
  "VESTIDO",
  "EXTERIOR",
  "CALZADO",
  "ACCESORIO",
];

export function infoSubtipo(prenda) {
  const tipo = TIPOS[prenda?.tipo];
  if (!tipo) return {};
  return tipo.subtipos[prenda.subtipo] || Object.values(tipo.subtipos)[0];
}

export function nombrePrenda(prenda) {
  if (prenda?.nombre) return prenda.nombre;
  return infoSubtipo(prenda).nombre || "Prenda";
}

export const PATRONES = [
  { id: "LISO", nombre: "Liso" },
  { id: "RAYAS", nombre: "Rayas" },
  { id: "CUADROS", nombre: "Cuadros" },
  // Gráfico/logo en el pecho (lo típico de un hoodie o camiseta estampada):
  // en el maniquí se dibuja recortado de la foto real de la prenda.
  { id: "ESTAMPADO", nombre: "Estampado en el pecho" },
  // Estampado por toda la tela (flores, camuflado, tie-dye…)
  { id: "ESTAMPADO_TOTAL", nombre: "Estampado completo" },
  { id: "TEXTURA", nombre: "Textura" },
];

export const TEMPORADAS = [
  { id: "INVIERNO", nombre: "Invierno", icono: "snow-outline" },
  { id: "OTONO", nombre: "Otoño", icono: "leaf-outline" },
  { id: "PRIMAVERA", nombre: "Primavera", icono: "flower-outline" },
  { id: "VERANO", nombre: "Verano", icono: "sunny-outline" },
];

export const ANIMOS = [
  { id: "CON_ENERGIA", nombre: "Con energía", emoji: "⚡" },
  { id: "TRANQUILO", nombre: "Tranquilo", emoji: "🌿" },
  { id: "SEGURO", nombre: "Seguro", emoji: "😎" },
  { id: "CREATIVO", nombre: "Creativo", emoji: "🎨" },
  { id: "BAJONEADO", nombre: "Bajoneado", emoji: "🌧️" },
];

export const OCASIONES = [
  { id: "UNIVERSIDAD", nombre: "Universidad", icono: "school-outline", rango: [1, 3] },
  { id: "TRABAJO", nombre: "Trabajo", icono: "briefcase-outline", rango: [3, 4] },
  { id: "SALIDA", nombre: "Salida", icono: "wine-outline", rango: [2, 4] },
  { id: "EVENTO_FORMAL", nombre: "Evento formal", icono: "ribbon-outline", rango: [4, 5] },
  { id: "DEPORTE", nombre: "Deporte", icono: "basketball-outline", rango: [1, 1] },
];

export const ESTADOS = [
  { id: "ACTIVA", nombre: "Activa" },
  { id: "LAVANDO", nombre: "Lavando" },
  { id: "ARCHIVADA", nombre: "Archivada" },
];

export const ETIQUETAS_VALORACION = [
  { id: "ME_GUSTARON_COLORES", nombre: "Me encantaron los colores" },
  { id: "COMODO", nombre: "Súper cómodo" },
  { id: "PASE_FRIO", nombre: "Pasé frío" },
  { id: "PASE_CALOR", nombre: "Pasé calor" },
  { id: "INCOMODO", nombre: "Incómodo" },
  { id: "MUY_FORMAL", nombre: "Muy formal" },
  { id: "MUY_INFORMAL", nombre: "Muy informal" },
];

/** Muestras para elegir el color a mano (y corregir la detección). */
export const MUESTRAS = [
  "#FFFFFF", "#F5F0E6", "#D9D4CC", "#A3A3A3", "#5C5C5C", "#1C1C1C",
  "#E8D5B5", "#C19A6B", "#8B5A2B", "#4E3524", "#6B6B47", "#3B5323",
  "#1B2A49", "#2F4A7A", "#5B7DB1", "#9CC3E6", "#B2DFDB", "#00897B",
  "#2E7D32", "#8BC34A", "#FFF176", "#FFC107", "#FF8F00", "#E64A19",
  "#C62828", "#800020", "#F48FB1", "#D81B60", "#B39DDB", "#6A1B9A",
];
