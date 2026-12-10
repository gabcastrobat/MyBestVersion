// "Mejora tu armario": detecta qué le falta a tu armario para vestir mejor,
// busca esas prendas en Pilas (https://pilasofertas.vercel.app, precios en COP con
// IVA) y mide cuántos outfits nuevos te abre cada producto.
// La parte de análisis es JS puro (se prueba con node); `buscarProductos`
// es la única que sale a internet.

import { deltaEHex, esNeutro, hexALch } from "./color.js";
import { ANALISIS_NEUTRO, outfitsConPrenda, rasgos } from "./motor.js";

export const URL_TIENDA = "https://pilasofertas.vercel.app";

// ---------------------------------------------------------------------------
// Colores con nombre (para buscar y para leer el título del producto)
// ---------------------------------------------------------------------------

export const COLORES = [
  { palabra: "negro", hex: "#1C1C1C", claves: ["negro", "negra", "black"] },
  { palabra: "blanco", hex: "#F5F5F2", claves: ["blanco", "blanca", "white"] },
  { palabra: "crudo", hex: "#EDE6D6", claves: ["crudo", "hueso", "marfil", "crema", "off white"] },
  { palabra: "gris", hex: "#8A8A8A", claves: ["gris", "grafito", "jaspe", "melange"] },
  { palabra: "beige", hex: "#C8B08A", claves: ["beige", "arena", "kaki", "khaki", "caqui", "taupe"] },
  { palabra: "camel", hex: "#C19A6B", claves: ["camel", "miel", "tabaco"] },
  { palabra: "café", hex: "#5A3E2B", claves: ["café", "cafe", "marrón", "marron", "chocolate", "brown"] },
  { palabra: "azul oscuro", hex: "#1B2A49", claves: ["azul oscuro", "navy", "marino", "índigo", "indigo", "azul noche"] },
  { palabra: "azul", hex: "#2F5DA8", claves: ["azul", "blue", "rey"] },
  { palabra: "celeste", hex: "#9CC3E6", claves: ["celeste", "azul claro", "light blue"] },
  { palabra: "verde oliva", hex: "#6B6B47", claves: ["oliva", "militar", "olive"] },
  { palabra: "verde", hex: "#2E7D32", claves: ["verde", "green"] },
  { palabra: "vino", hex: "#800020", claves: ["vino", "burdeos", "borgoña", "tinto"] },
  { palabra: "rojo", hex: "#C62828", claves: ["rojo", "red"] },
  { palabra: "rosado", hex: "#F48FB1", claves: ["rosado", "rosa", "fucsia", "pink"] },
  { palabra: "mostaza", hex: "#D4A017", claves: ["mostaza"] },
  { palabra: "amarillo", hex: "#FFD54F", claves: ["amarillo", "yellow"] },
  { palabra: "naranja", hex: "#E67E22", claves: ["naranja", "coral", "terracota"] },
  { palabra: "morado", hex: "#7E57C2", claves: ["morado", "lila", "lavanda", "violeta"] },
];

const sinTildes = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function nombreColor(hex) {
  let mejor = COLORES[0];
  let d = Infinity;
  for (const c of COLORES) {
    const dd = deltaEHex(hex, c.hex);
    if (dd < d) {
      d = dd;
      mejor = c;
    }
  }
  return mejor.palabra;
}

/** Color que menciona el título del producto (null si no dice ninguno). */
export function colorDelTitulo(titulo) {
  const t = ` ${sinTildes(titulo)} `;
  // Primero los de dos palabras ("azul oscuro" antes que "azul")
  const claves = COLORES.flatMap((c) => c.claves.map((k) => ({ k: sinTildes(k), hex: c.hex }))).sort((a, b) => b.k.length - a.k.length);
  for (const { k, hex } of claves) {
    if (new RegExp(`[^a-z]${k}[^a-z]`).test(t)) return hex;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Título del producto → tipo y subtipo del catálogo
// ---------------------------------------------------------------------------

// El orden importa: "chaqueta jean" antes que "jean", "camiseta" antes que "camisa".
const REGLAS_TIPO = [
  [/chaqueta.*(jean|denim)|(jean|denim).*chaqueta/, "EXTERIOR", "jean"],
  [/blazer|americana/, "EXTERIOR", "blazer"],
  [/acolchad|puffer|plumon/, "EXTERIOR", "acolchada"],
  [/rompevientos|cortavientos|windbreaker/, "EXTERIOR", "cortavientos"],
  [/impermeable/, "EXTERIOR", "impermeable"],
  [/chaqueta.*cuero|cuero.*chaqueta|biker/, "EXTERIOR", "cuero"],
  [/abrigo|gabardina|trench/, "EXTERIOR", "abrigo"],
  [/chaqueta|bomber|chamarra|overshirt|sobrecamisa/, "EXTERIOR", "jean"],
  [/hoodie|capota|capucha/, "SUPERIOR", "hoodie"],
  [/buzo|sueter|sweater|saco|cardigan|crewneck|sudadera cerrada/, "SUPERIOR", "buzo"],
  [/polo/, "SUPERIOR", "polo"],
  [/camiseta|t-shirt|tshirt|playera/, "SUPERIOR", "camiseta"],
  [/camisa|guayabera/, "SUPERIOR", "camisa"],
  [/blusa/, "SUPERIOR", "blusa"],
  [/esqueleto|top|crop/, "SUPERIOR", "top"],
  [/jogger|sudadera/, "INFERIOR", "jogger"],
  [/legging|leggin|licra/, "INFERIOR", "leggins"],
  [/short|bermuda/, "INFERIOR", "short"],
  [/jean|denim/, "INFERIOR", "jean"],
  [/pantalon|chino|cargo/, "INFERIOR", "tela"],
  [/tenis|zapatilla|sneaker/, "CALZADO", "tenis"],
  [/bota|botin/, "CALZADO", "botas"],
  [/mocasin|loafer/, "CALZADO", "mocasines"],
  [/sandalia|chancla/, "CALZADO", "sandalias"],
  [/zapato/, "CALZADO", "formales"],
  [/gorra|cachucha/, "ACCESORIO", "gorra"],
  [/sombrero/, "ACCESORIO", "sombrero"],
  [/gafas|lentes de sol/, "ACCESORIO", "gafas"],
  [/bufanda/, "ACCESORIO", "bufanda"],
  [/reloj|pulsera/, "ACCESORIO", "reloj"],
  [/morral|mochila/, "ACCESORIO", "morral"],
  [/bolso|cartera|rinonera|canguro/, "ACCESORIO", "bolso"],
];

export function tipoDelTitulo(titulo) {
  const t = sinTildes(titulo);
  for (const [re, tipo, subtipo] of REGLAS_TIPO) if (re.test(t)) return { tipo, subtipo };
  return null;
}

function patronDelTitulo(titulo) {
  const t = sinTildes(titulo);
  if (/rayas|rayado|lineas/.test(t)) return "RAYAS";
  if (/cuadros|plaid|escoces/.test(t)) return "CUADROS";
  if (/estampad|print|grafic|floral|flores|camufl/.test(t)) return /floral|flores|camufl|tie.?dye/.test(t) ? "ESTAMPADO_TOTAL" : "ESTAMPADO";
  return "LISO";
}

// ---------------------------------------------------------------------------
// ¿Qué le falta a tu armario?
// ---------------------------------------------------------------------------

const N = (tipo, subtipo, color, consulta, razon, prioridad) => ({
  id: `${tipo}-${subtipo}-${color}`,
  tipo,
  subtipo,
  color,
  consulta,
  razon,
  prioridad,
});

/**
 * Lista priorizada de prendas que más mejorarían el armario.
 * @param {Object[]} prendas
 * @param {{silueta?: string}} ajustes
 * @param {Object|null} paleta  paleta de colorimetría (favorecedores)
 */
export function necesidades(prendas, ajustes = {}, paleta = null, analisis = null) {
  // En clima cálido (p. ej. la costa) el acento de color va en una camiseta, no en un buzo
  const calido = (analisis?.tDia ?? 0) >= 24;
  const activas = prendas.filter((p) => (p.estado || "ACTIVA") !== "ARCHIVADA");
  const r = activas.map((p) => ({ p, ...rasgos(p) }));
  const de = (capas) => r.filter((x) => capas.includes(x.capa));
  // Todo outfit lleva camiseta: es lo primero que no puede faltar
  const camisetas = r.filter((x) => x.camiseta);
  const inf = de(["INFERIOR"]);
  const ext = de(["EXTERIOR"]);
  const zap = de(["CALZADO"]);
  const acc = de(["ACCESORIO"]);
  const fem = ajustes.silueta === "FEMENINA";
  const g = fem ? "mujer" : "hombre";
  const out = [];
  const tieneColor = (lista, hex, umbral = 14) => lista.some((x) => deltaEHex(x.color, hex) < umbral);
  const claro = (x) => hexALch(x.color).L > 75;
  const oscuro = (x) => hexALch(x.color).L < 35;

  // 1. Lo que impide armar outfits
  if (!zap.length) out.push(N("CALZADO", "tenis", "#F5F5F2", `tenis blancos ${g}`, "No tienes calzado: unos tenis blancos van con todo", 100));
  if (!inf.length) out.push(N("INFERIOR", "jean", "#2F4A7A", `jean ${g}`, "Sin pantalón no hay outfit: un jean azul es la base", 99));
  if (!camisetas.length) out.push(N("SUPERIOR", "camiseta", "#F5F5F2", `camiseta blanca ${g}`, "Sin camiseta no hay outfit: una blanca va con todo", 98));

  // 2. Básicos que multiplican combinaciones
  if (camisetas.length && !camisetas.some((x) => claro(x) && x.neutro))
    out.push({ ...N("SUPERIOR", "camiseta", "#F5F5F2", `camiseta blanca ${g}`, "Una camiseta blanca combina con todo lo que ya tienes", 80), basico: true });
  if (camisetas.length && !camisetas.some((x) => oscuro(x) && x.neutro))
    out.push({ ...N("SUPERIOR", "camiseta", "#1C1C1C", `camiseta negra ${g}`, "Un básico oscuro da contraste a tus prendas claras", 70), basico: true });
  if (inf.length && !inf.some((x) => x.subtipo === "jean" || /jean/.test(x.p.subtipo || "")))
    out.push(N("INFERIOR", "jean", "#2F4A7A", `jean ${g}`, "El jean es el comodín que más outfits te abre", 78));
  if (inf.length && !tieneColor(inf, "#C8B08A", 18) && inf.every((x) => oscuro(x) || !x.neutro))
    out.push(N("INFERIOR", "tela", "#C8B08A", `pantalon chino beige ${g}`, "Un pantalón claro equilibra un armario de inferiores oscuros", 66));

  // 3. Subir el nivel: formalidad y capas
  const maxFormal = Math.max(0, ...activas.map((p) => rasgos(p).formalidad));
  if (maxFormal < 3)
    out.push(
      fem
        ? N("SUPERIOR", "blusa", "#F5F5F2", "blusa blanca mujer", "Todo tu armario es casual: una blusa te sirve para trabajo y salidas", 75)
        : N("SUPERIOR", "camisa", "#9CC3E6", "camisa oxford hombre", "Todo tu armario es casual: una camisa oxford te sube el nivel al instante", 75),
    );
  if (!ext.length)
    out.push(N("EXTERIOR", "jean", "#5B7DB1", `chaqueta jean ${g}`, "Una chaqueta como tercera capa convierte un outfit simple en uno pensado", 74));
  else if (!ext.some((x) => x.formalidad >= 3))
    out.push(
      fem
        ? N("EXTERIOR", "blazer", "#1C1C1C", "blazer mujer", "Un blazer sobre lo casual que ya tienes = look elegante sin esfuerzo", 60)
        : N("EXTERIOR", "cuero", "#1C1C1C", "chaqueta cuero hombre", "Una chaqueta estructurada eleva tus hoodies y camisetas", 60),
    );
  if (zap.length && zap.every((x) => x.formalidad < 3))
    out.push(
      fem
        ? N("CALZADO", "botas", "#1C1C1C", "botines negros mujer", "Solo tienes calzado casual: unos botines sirven para salir", 64)
        : N("CALZADO", "botas", "#5A3E2B", "botas cuero hombre", "Solo tienes calzado casual: unas botas café sirven para salir", 64),
    );
  if (zap.length && !zap.some((x) => claro(x)))
    out.push(N("CALZADO", "tenis", "#F5F5F2", `tenis blancos ${g}`, "Unos tenis blancos aligeran cualquier outfit", 58));

  // 4. Color: un acento de tu paleta que todavía no tienes
  const neutrales = activas.filter((p) => esNeutro(p.colorPrincipal || "#808080")).length;
  if (activas.length >= 4 && neutrales / activas.length > 0.75) {
    const candidatos = (paleta?.favorecedores || [])
      .map((c) => c.hex)
      .filter((hex) => !esNeutro(hex) && !tieneColor(r, hex, 20));
    const hex = candidatos[0] || (fem ? "#800020" : "#6B6B47");
    const pieza = calido ? "camiseta" : "buzo";
    out.push(
      N("SUPERIOR", pieza, hex, `${pieza} ${nombreColor(hex)} ${g}`, paleta ? `Tu armario es casi todo neutro: un ${nombreColor(hex)} de tu paleta ${paleta.nombre} le da vida` : `Tu armario es casi todo neutro: un acento ${nombreColor(hex)} le da vida`, 62),
    );
  }
  if (!acc.length) out.push(N("ACCESORIO", "reloj", "#C0C0C0", `reloj ${g}`, "Un accesorio termina el outfit", 40));

  // Sin repetir búsquedas
  const vistos = new Set();
  return out
    .filter((n) => (vistos.has(n.consulta) ? false : vistos.add(n.consulta)))
    .sort((a, b) => b.prioridad - a.prioridad);
}

// ---------------------------------------------------------------------------
// Productos → prendas "virtuales" y su valor para tu armario
// ---------------------------------------------------------------------------

/** Convierte un producto de Pilas en una prenda que el motor entiende. */
export function prendaDesdeProducto(deal, necesidad) {
  const tipo = tipoDelTitulo(deal.title) || { tipo: necesidad.tipo, subtipo: necesidad.subtipo };
  const color = colorDelTitulo(deal.title) || (tipo.subtipo === "jean" ? "#3A5A8C" : necesidad.color);
  return {
    id: `tienda:${deal.id}`,
    tipo: tipo.tipo,
    subtipo: tipo.subtipo,
    nombre: deal.title.length > 40 ? `${deal.title.slice(0, 38)}…` : deal.title,
    colorPrincipal: color,
    colores: [{ hex: color, proporcion: 1 }],
    patron: patronDelTitulo(deal.title),
    esNeutro: esNeutro(color),
    estado: "ACTIVA",
    // La foto del producto: se ve en las miniaturas y, si es estampada, el
    // maniquí recorta el estampado del pecho de esa foto.
    foto: deal.image,
    recorte: { x: 0.5, y: 0.42, zoom: 2.4 },
    tienda: true,
    url: deal.url,
  };
}

/**
 * ¿Cuánto mejora tu armario este producto?
 * @returns {{ prenda, outfits, mejor, nuevos, valor }}
 */
export function evaluarProducto(deal, necesidad, prendas, contexto) {
  const prenda = prendaDesdeProducto(deal, necesidad);
  const { outfits } = outfitsConPrenda([...prendas, prenda], prenda, {
    ...contexto,
    analisis: contexto.analisis || ANALISIS_NEUTRO,
    n: 6,
  });
  const mejor = outfits[0] || null;
  const media = outfits.length ? outfits.reduce((a, o) => a + o.puntaje, 0) / outfits.length : 0;
  // Valor: calidad de los outfits que abre + cantidad + algo de descuento
  const valor = 0.65 * media + 0.25 * Math.min(1, outfits.length / 6) + 0.1 * Math.min(1, (deal.discountPct || 0) / 50);
  return { deal, prenda, outfits, mejor, nuevos: outfits.length, valor };
}

/** Género de los productos a mostrar según la silueta elegida. */
export function generoDe(ajustes = {}) {
  return ajustes.silueta === "FEMENINA" ? "mujer" : "hombre";
}

const ESTAMPADO_TITULO = /estampad|print|gr[aá]fic|logo/i;

/**
 * Deja solo ropa real del género pedido. Si la necesidad es un básico
 * (camiseta blanca/negra), descarta las estampadas cuando hay lisas.
 */
export function filtrarProductos(deals, genero, necesidad = null) {
  const validos = (deals || []).filter(
    (d) =>
      d &&
      d.productType === "ropa" &&
      !d.suspicious &&
      d.image &&
      (!d.gender || d.gender === genero || d.gender === "unisex"),
  );
  if (!necesidad?.basico) return validos;
  const lisos = validos.filter((d) => !ESTAMPADO_TITULO.test(d.title || ""));
  return lisos.length ? lisos : validos;
}

// ---------------------------------------------------------------------------
// Red
// ---------------------------------------------------------------------------

/**
 * Busca en Pilas. Usa la ruta propia /api/tienda/buscar (evita CORS en web)
 * y, si no está desplegada, va directo a la tienda (en el teléfono no hay CORS).
 */
export async function buscarProductos(consulta, { base = "", web = false, signal } = {}) {
  const q = encodeURIComponent(consulta);
  const intentos = [`${base}/api/tienda/buscar?q=${q}`];
  if (!web) intentos.push(`${URL_TIENDA}/api/search?q=${q}&cat=ropa`);
  let ultimo;
  for (const url of intentos) {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const datos = await res.json();
      if (Array.isArray(datos?.deals)) return datos.deals;
      throw new Error("Respuesta sin productos");
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      ultimo = e;
    }
  }
  throw ultimo || new Error("No se pudo buscar");
}

export function formatoCOP(n) {
  return `$ ${Math.round(n || 0).toLocaleString("es-CO")}`;
}
