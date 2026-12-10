// Motor de recomendación de outfits (§8 del plan del Carrusel de atuendos).
// 1. Genera candidatos válidos (filtros duros: lluvia, formalidad, patrones).
// 2. Los ordena con un puntaje ponderado y explicable:
//    clima · armonía · colorimetría · rotación · ánimo · ocasión.
// 3. Devuelve una selección diversa: el primero es el "outfit del día".
// Estructura de un outfit: camiseta (siempre) + capa media opcional (buzo,
// hoodie o camisa) + inferior + chaqueta opcional + calzado + accesorio.
// Buzo/hoodie y chaqueta nunca van juntos.
// JS puro: se prueba con `node scripts/probar-motor.mjs`.

import { enCatalogo, infoSubtipo, nombrePrenda, OCASIONES } from "./catalogo.js";
import { deltaEHex, difTono, esNeutro, hexALch } from "./color.js";

export const PESOS = {
  clima: 0.3,
  armonia: 0.25,
  colorimetria: 0.15,
  rotacion: 0.15,
  animo: 0.1,
  ocasion: 0.05,
};

const DIA = 24 * 60 * 60 * 1000;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Propiedades efectivas de una prenda: lo que el usuario puso + lo del subtipo. */
export function rasgos(prenda) {
  const info = infoSubtipo(prenda);
  return {
    ...info,
    capa: info.capa,
    abrigo: prenda.abrigo ?? info.abrigo ?? 2,
    formalidad: prenda.formalidad ?? info.formalidad ?? 2,
    impermeable: prenda.impermeable ?? !!info.impermeable,
    color: prenda.colorPrincipal || prenda.colores?.[0]?.hex || "#808080",
    neutro:
      prenda.esNeutro ?? esNeutro(prenda.colorPrincipal || "#808080"),
    patron: prenda.patron || "LISO",
  };
}

export function claveOutfit(lista) {
  return lista
    .map((p) => p.id)
    .sort()
    .join("|");
}

// ---------------------------------------------------------------------------
// Sub-puntajes
// ---------------------------------------------------------------------------

export function abrigoOutfit(o) {
  const r = (p) => (p ? rasgos(p).abrigo : 0);
  // La camiseta debajo de un buzo o camisa suma un poco de abrigo
  const sup = o.media ? r(o.media) + 0.3 : r(o.superior);
  const inf = r(o.inferior);
  let total = 0.45 * sup + 0.25 * inf + (o.exterior ? 0.6 * r(o.exterior) : 0);
  if (o.calzado && rasgos(o.calzado).abrigo >= 4) total += 0.15;
  if (o.accesorio && rasgos(o.accesorio).frio) total += 0.35;
  return clamp(total, 1, 5);
}

export function puntajeClima(o, analisis, clima) {
  const abrigo = abrigoOutfit(o);
  const d = Math.abs(abrigo - analisis.abrigoRequerido);
  let p = 1 - 0.3 * d;
  if (analisis.porCapas && o.exterior) p += 0.1;
  if (analisis.solFuerte && o.accesorio && rasgos(o.accesorio).sol) p += 0.05;
  if (analisis.lluvia) {
    const algunaImpermeable = o.lista.some((x) => rasgos(x).impermeable);
    if (algunaImpermeable) p += 0.1;
  }
  if (clima?.tempAparenteMax > 24 && o.exterior && rasgos(o.exterior).abrigo >= 4) {
    p -= 0.3;
  }
  if (analisis.abrigoRequerido <= 1 && o.calzado && rasgos(o.calzado).abrigo >= 4) p -= 0.2;
  return clamp(p);
}

/** Relación de armonía entre dos colores no neutros (tabla §8.2). */
function relacion(c1, c2) {
  const a = hexALch(c1);
  const b = hexALch(c2);
  const dh = difTono(a.h, b.h);
  if (dh < 15) return Math.abs(a.L - b.L) > 15 ? 0.9 : 0.7;
  if (dh <= 45) return 0.85;
  if (dh >= 150) return Math.min(a.C, b.C) < 25 ? 0.95 : 0.8;
  if (Math.abs(dh - 120) <= 15) return 0.65;
  return a.C > 35 && b.C > 35 ? 0.3 : 0.55;
}

export function tipoArmonia(colores) {
  const noNeutros = colores.filter((c) => !esNeutro(c));
  if (noNeutros.length === 0) return "neutros";
  if (noNeutros.length === 1) return "acento";
  const a = hexALch(noNeutros[0]);
  const b = hexALch(noNeutros[1]);
  const dh = difTono(a.h, b.h);
  if (dh < 15) return "monocromático";
  if (dh <= 45) return "análogos";
  if (dh >= 150) return "complementarios";
  if (Math.abs(dh - 120) <= 15) return "triádicos";
  return "contraste";
}

export function coloresDe(o) {
  const out = [];
  o.lista.forEach((p) => {
    const r = rasgos(p);
    out.push(r.color);
    const segundo = p.colores?.[1];
    if (segundo && segundo.proporcion >= 0.25) out.push(segundo.hex);
  });
  return out;
}

export function puntajeArmonia(o) {
  const colores = coloresDe(o);
  const noNeutros = [...new Set(colores.filter((c) => !esNeutro(c)))];
  let p;
  if (noNeutros.length === 0) p = 0.75;
  else if (noNeutros.length === 1) p = 0.88;
  else {
    let suma = 0;
    let n = 0;
    for (let i = 0; i < noNeutros.length; i++) {
      for (let j = i + 1; j < noNeutros.length; j++) {
        suma += relacion(noNeutros[i], noNeutros[j]);
        n++;
      }
    }
    p = suma / n;
  }
  if (noNeutros.length > 3) p -= 0.2;
  const anclaNeutra = [o.inferior, o.calzado].some(
    (x) => x && rasgos(x).neutro,
  );
  if (anclaNeutra) p += 0.05;
  return clamp(p);
}

export function puntajeColorimetria(o, paleta) {
  if (!paleta) return 0.5;
  const cerca = o.exterior || o.media || o.superior;
  if (!cerca) return 0.5;
  const c = rasgos(cerca).color;
  const dMin = Math.min(...paleta.favorecedores.map((f) => deltaEHex(c, f.hex)));
  let p = 1 - clamp(dMin / 30);
  if (paleta.evitar.some((e) => deltaEHex(c, e.hex) < 10)) p -= 0.4;
  if (rasgos(cerca).neutro) p = Math.max(p, 0.6);
  return clamp(p);
}

export function puntajeRotacion(o, contexto) {
  const { historial = [], ajustes = {}, ahora = Date.now() } = contexto;
  const diasOutfit = ajustes.diasSinRepetirOutfit ?? 7;
  const diasPrenda = ajustes.diasSinRepetirPrenda ?? 2;
  const clave = claveOutfit(o.lista);
  const repetido = historial.some(
    (h) => h.clave === clave && ahora - new Date(h.fecha).getTime() < diasOutfit * DIA,
  );
  if (repetido) return 0;
  let p = 1;
  o.lista.forEach((prenda) => {
    const r = rasgos(prenda);
    const exenta =
      r.capa === "CALZADO" || (r.capa === "ACCESORIO" && r.neutro) || (r.repetible && r.neutro);
    if (exenta || !prenda.ultimaVezUsada) return;
    const dias = (ahora - new Date(prenda.ultimaVezUsada).getTime()) / DIA;
    if (dias < diasPrenda) p -= 0.35;
  });
  const olvidada = o.lista.some((prenda) => {
    const ref = prenda.ultimaVezUsada || prenda.fechaAlta;
    return ref && (ahora - new Date(ref).getTime()) / DIA > 30;
  });
  if (olvidada) p += 0.1;
  return clamp(p);
}

function calidoSaturado(hex) {
  const { C, h } = hexALch(hex);
  return C > 35 && (h <= 90 || h >= 345);
}

export function puntajeAnimo(o, animo, modoBajoneado = "ACOMPANAR") {
  if (!animo) return 0.5;
  const colores = coloresDe(o);
  const lch = colores.map(hexALch);
  const r = o.lista.map(rasgos);
  const frac = (f) => lch.filter(f).length / Math.max(1, lch.length);
  const comodidad = r.filter((x) => x.comoda).length / Math.max(1, r.length);
  switch (animo) {
    case "CON_ENERGIA": {
      const calidos = colores.filter(calidoSaturado).length;
      const color = clamp(calidos / 2);
      const estilo = r.some((x) => x.deportiva) ? 1 : 0.5;
      const Ls = lch.map((c) => c.L);
      const contraste = clamp((Math.max(...Ls) - Math.min(...Ls)) / 60);
      return 0.4 * color + 0.3 * estilo + 0.3 * contraste;
    }
    case "TRANQUILO": {
      const color = frac((c) => (c.h >= 150 && c.h <= 260 && c.C < 50) || c.C < 14);
      const estilo = 0.5 + comodidad / 2;
      const Ls = lch.map((c) => c.L);
      const suave = 1 - clamp((Math.max(...Ls) - Math.min(...Ls)) / 70);
      return 0.4 * color + 0.3 * estilo + 0.3 * suave;
    }
    case "SEGURO": {
      const oscuros = frac((c) => c.L < 38);
      const acentos = colores.filter((c) => !esNeutro(c)).length;
      const color = clamp(oscuros + (acentos === 1 ? 0.3 : 0));
      const estructura = r.some((x) => x.estructurada) ? 1 : 0.4;
      const formal = clamp((Math.min(...r.map((x) => x.formalidad)) - 1) / 3);
      return 0.4 * color + 0.3 * estructura + 0.3 * formal;
    }
    case "CREATIVO": {
      const tipo = tipoArmonia(colores);
      const color = ["complementarios", "triádicos"].includes(tipo) ? 1 : tipo === "análogos" ? 0.6 : 0.3;
      const patron = r.filter((x) => x.patron !== "LISO").length === 1 ? 1 : 0.4;
      const acc = o.accesorio && !rasgos(o.accesorio).neutro ? 1 : 0.5;
      return 0.4 * color + 0.3 * patron + 0.3 * acc;
    }
    case "BAJONEADO": {
      if (modoBajoneado === "LEVANTAR") {
        const acentos = colores.filter(calidoSaturado).length;
        return 0.4 * (acentos === 1 ? 1 : acentos === 0 ? 0.3 : 0.5) + 0.6 * (0.3 + comodidad);
      }
      const suaves = frac((c) => c.C < 25);
      return 0.4 * suaves + 0.6 * (0.3 + comodidad);
    }
    default:
      return 0.5;
  }
}

/**
 * Prendas que "se ven" para juzgar la formalidad: sin accesorios y sin la
 * camiseta cuando va tapada por un buzo o una camisa.
 */
function visibles(o) {
  return o.lista.filter((p) => rasgos(p).capa !== "ACCESORIO" && !(o.media && p === o.superior));
}

export function puntajeOcasion(o, ocasion) {
  if (!ocasion) return 0.5;
  const def = OCASIONES.find((x) => x.id === ocasion);
  if (!def) return 0.5;
  const [a, b] = def.rango;
  const r = visibles(o).map(rasgos);
  return r.filter((x) => x.formalidad >= a && x.formalidad <= b).length / Math.max(1, r.length);
}

/** Ajuste ±0,1 por valoraciones pasadas de outfits parecidos. */
export function ajustePorValoraciones(o, valoraciones = []) {
  if (valoraciones.length === 0) return 0;
  const ids = new Set(o.lista.map((p) => p.id));
  let suma = 0;
  let peso = 0;
  valoraciones.forEach((v) => {
    const comunes = (v.prendaIds || []).filter((id) => ids.has(id)).length;
    if (comunes < 2) return;
    const w = comunes / Math.max(ids.size, 1);
    suma += ((v.estrellas - 3) / 2) * w;
    peso += w;
  });
  return peso ? clamp((suma / peso) * 0.1, -0.1, 0.1) : 0;
}

// ---------------------------------------------------------------------------
// Reglas duras
// ---------------------------------------------------------------------------

export function reglasDuras(o, analisis, ocasion) {
  const r = o.lista.map(rasgos);
  // Siempre con camiseta, y buzo/hoodie o chaqueta: uno de los dos, no ambos
  if (!o.superior || !rasgos(o.superior).camiseta) return false;
  if (o.media && o.exterior && rasgos(o.media).buzo) return false;
  if (analisis.lluvia && o.calzado && rasgos(o.calzado).abierto) return false;
  if (ocasion === "EVENTO_FORMAL") {
    const minimo = Math.min(...visibles(o).map((x) => rasgos(x).formalidad));
    if (minimo < 3) return false;
  }
  if (ocasion === "DEPORTE") {
    const ropa = o.lista.filter((p) => ["BASE", "MEDIA", "INFERIOR", "CALZADO"].includes(rasgos(p).capa));
    if (ropa.some((p) => !rasgos(p).deportiva)) return false;
  }
  const protagonistas = r.filter((x) => ["RAYAS", "CUADROS", "ESTAMPADO", "ESTAMPADO_TOTAL"].includes(x.patron));
  if (protagonistas.length > 1) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Generación de candidatos
// ---------------------------------------------------------------------------

function mejores(lista, n, puntaje) {
  return [...lista].sort((a, b) => puntaje(b) - puntaje(a)).slice(0, n);
}

function armar(partes) {
  const lista = [partes.superior, partes.media, partes.inferior, partes.exterior, partes.calzado, partes.accesorio].filter(Boolean);
  return { ...partes, lista };
}

/**
 * @param {Object} [fija] prenda que TODOS los candidatos deben llevar
 *   ("arma outfits en torno a esta prenda").
 */
export function generarCandidatos(prendas, analisis, ocasion, fija = null) {
  const activas = prendas.filter(
    (p) => (p.estado || "ACTIVA") === "ACTIVA" && p.id !== fija?.id && enCatalogo(p),
  );
  const porCapa = (capas) => activas.filter((p) => capas.includes(rasgos(p).capa));
  // Prendas olvidadas desempatan a su favor (sin azar: el resultado es estable)
  const ajuste = (p) =>
    -Math.abs(rasgos(p).abrigo - analisis.abrigoRequerido) -
    (p.vecesUsada || 0) * 0.001;

  const rFija = fija ? rasgos(fija) : null;
  const k = fija ? 2 : 1; // con una prenda fija se exploran más compañeras

  let camisetas = mejores(activas.filter((p) => rasgos(p).camiseta), 6 * k, ajuste);
  let medias = [null, ...mejores(porCapa(["MEDIA"]), 4 * k, ajuste)];
  let inferiores = mejores(porCapa(["INFERIOR"]), 6 * k, ajuste);
  let exteriores = [null, ...mejores(porCapa(["EXTERIOR"]), 4 * k, ajuste)];
  const calzados = mejores(porCapa(["CALZADO"]), 4 * k, ajuste);
  const accesorios = porCapa(["ACCESORIO"]);
  let zapatos = calzados.length ? calzados : [null];

  // Accesorio sugerido según el día: bufanda con frío, gorra/gafas con sol
  let accesorio =
    accesorios.find((a) => analisis.abrigoRequerido >= 4 && rasgos(a).frio) ||
    accesorios.find((a) => analisis.solFuerte && rasgos(a).sol) ||
    null;

  if (rFija?.camiseta) {
    camisetas = [fija];
  } else if (rFija?.capa === "MEDIA") {
    medias = [fija];
    // Con buzo/hoodie no va chaqueta
    if (rFija.buzo) exteriores = [null];
  } else if (rFija?.capa === "INFERIOR") {
    inferiores = [fija];
  } else if (rFija?.capa === "EXTERIOR") {
    exteriores = [fija];
    medias = medias.filter((m) => !m || !rasgos(m).buzo);
  } else if (rFija?.capa === "CALZADO") {
    zapatos = [fija];
  } else if (rFija?.capa === "ACCESORIO") {
    accesorio = fija;
  } else if (fija) {
    // Prenda que no cabe en ningún puesto (p. ej. una blusa o algo retirado
    // del catálogo): no hay outfit que la lleve.
    return [];
  }

  const combos = [];
  for (const superior of camisetas) {
    for (const media of medias) {
      const conBuzo = !!media && rasgos(media).buzo;
      for (const inferior of inferiores) {
        for (const exterior of exteriores) {
          if (conBuzo && exterior) continue;
          for (const calzado of zapatos) {
            combos.push(armar({ superior, media, inferior, exterior, calzado, accesorio }));
          }
        }
      }
    }
  }
  return combos.filter((o) => reglasDuras(o, analisis, ocasion));
}

// ---------------------------------------------------------------------------
// Razones (explicables) y avisos
// ---------------------------------------------------------------------------

function razones(o, sub, contexto) {
  const { analisis, clima, paleta, animo } = contexto;
  const lista = [];
  const abrigo = abrigoOutfit(o);
  if (sub.clima >= 0.7) {
    lista.push({
      peso: sub.clima * PESOS.clima,
      icono: "thermometer-outline",
      texto: clima?.supuesto
        ? `Abrigo ${abrigo.toFixed(1)}/5 para un día templado`
        : `Abriga justo para ~${Math.round(analisis.tDia)} °C`,
    });
  }
  const tipo = tipoArmonia(coloresDe(o));
  if (sub.armonia >= 0.7) {
    const textos = {
      neutros: "Base neutra: combina sí o sí",
      acento: "Neutros con un solo acento de color",
      "monocromático": "Look monocromático con contraste de luz",
      "análogos": "Colores análogos, se ven armónicos",
      complementarios: "Complementarios bien equilibrados",
      "triádicos": "Combinación triádica atrevida",
      contraste: "Contraste de color controlado",
    };
    lista.push({ peso: sub.armonia * PESOS.armonia, icono: "color-palette-outline", texto: textos[tipo] });
  }
  if (paleta && sub.colorimetria >= 0.65) {
    lista.push({
      peso: sub.colorimetria * PESOS.colorimetria,
      icono: "sparkles-outline",
      texto: `Cerca de tu cara: favorece tu paleta ${paleta.nombre}`,
    });
  }
  if (sub.rotacion >= 0.95 && (contexto.historial || []).length > 0) {
    lista.push({ peso: sub.rotacion * PESOS.rotacion, icono: "refresh-outline", texto: "No lo has repetido últimamente" });
  }
  if (animo && sub.animo >= 0.6) {
    lista.push({ peso: sub.animo * PESOS.animo, icono: "happy-outline", texto: "Va con cómo te sientes hoy" });
  }
  return lista.sort((a, b) => b.peso - a.peso).slice(0, 3);
}

function avisos(o, analisis) {
  const out = [];
  if (analisis.lluviaFuerte && !o.lista.some((p) => rasgos(p).impermeable)) {
    out.push({ icono: "umbrella-outline", texto: "Lleva paraguas: no hay prenda impermeable" });
  }
  if (analisis.porCapas && !o.exterior) {
    out.push({ icono: "layers-outline", texto: "El día cambia mucho: una capa extra te salva" });
  }
  if (analisis.solFuerte) {
    out.push({ icono: "sunny-outline", texto: "UV alto: bloqueador y gafas" });
  }
  return out;
}

// ---------------------------------------------------------------------------
// API principal
// ---------------------------------------------------------------------------

/**
 * @param {Object[]} prendas
 * @param {Object} contexto - { clima, analisis, paleta, animo, ocasion,
 *   historial, valoraciones, ajustes, ahora }
 * @returns {{ outfits: Object[], faltan: string[] }}
 */
export function recomendar(prendas, contexto) {
  const { analisis, ocasion, n = 10 } = contexto;
  const faltan = faltantes(prendas);
  let candidatos = generarCandidatos(prendas, analisis, ocasion);
  let relajado = false;
  if (candidatos.length === 0 && ocasion) {
    // Mejor esfuerzo: sin el filtro de ocasión
    candidatos = generarCandidatos(prendas, analisis, null);
    relajado = candidatos.length > 0;
  }
  const puntuados = candidatos.map((o) => ({
    ...puntuar(o, contexto),
    id: claveOutfit(o.lista),
    relajado,
  }));
  puntuados.sort((a, b) => b.puntaje - a.puntaje);
  return { outfits: seleccionDiversa(puntuados, n), faltan };
}

/** El carrusel no muestra dos outfits que compartan más de 1 prenda de ropa. */
export function seleccionDiversa(ordenados, n = 10) {
  const elegidos = [];
  const ropa = (o) => o.lista.filter((p) => !["CALZADO", "ACCESORIO"].includes(rasgos(p).capa)).map((p) => p.id);
  for (const o of ordenados) {
    if (elegidos.length >= n) break;
    const ids = ropa(o);
    const choca = elegidos.some((e) => ropa(e).filter((id) => ids.includes(id)).length > 1);
    if (!choca) elegidos.push(o);
  }
  // Armario chico: se completa con lo mejor que quede, aunque se parezca
  for (const o of ordenados) {
    if (elegidos.length >= Math.min(n, 4)) break;
    if (!elegidos.includes(o)) elegidos.push(o);
  }
  return elegidos;
}

/** Día "promedio" para cuando no hay clima (o para ideas sin fecha). */
export const ANALISIS_NEUTRO = {
  abrigoRequerido: 2.5,
  temporada: "PRIMAVERA",
  porCapas: false,
  lluvia: false,
  lluviaFuerte: false,
  solFuerte: false,
  tDia: 19,
};

/**
 * Outfits diseñados en torno a UNA prenda: todas las combinaciones de tu
 * armario que la llevan, puntuadas con el mismo criterio del motor.
 * Si el clima de hoy no deja ninguna (p. ej. un abrigo en día caluroso), se
 * arma para un día templado y se marca `sinClima`.
 * @returns {{ outfits: Object[], sinClima: boolean, faltan: string[] }}
 */
export function outfitsConPrenda(prendas, ancla, contexto) {
  const { ocasion, n = 8 } = contexto;
  let analisis = contexto.analisis || ANALISIS_NEUTRO;
  let sinClima = !contexto.analisis;
  let candidatos = generarCandidatos(prendas, analisis, ocasion, ancla);
  if (candidatos.length === 0 && ocasion) candidatos = generarCandidatos(prendas, analisis, null, ancla);
  if (candidatos.length === 0 && analisis !== ANALISIS_NEUTRO) {
    analisis = ANALISIS_NEUTRO;
    sinClima = true;
    candidatos = generarCandidatos(prendas, analisis, null, ancla);
  }
  const ctx = { ...contexto, analisis, clima: sinClima ? { supuesto: true } : contexto.clima };
  const puntuados = candidatos
    .map((o) => ({ ...puntuar(o, ctx), id: claveOutfit(o.lista) }))
    .sort((a, b) => b.puntaje - a.puntaje);
  // Diversidad: dos outfits no repiten la misma compañera principal
  const elegidos = [];
  const companeras = (o) =>
    o.lista.filter((p) => p.id !== ancla.id && !["CALZADO", "ACCESORIO"].includes(rasgos(p).capa)).map((p) => p.id);
  for (const o of puntuados) {
    if (elegidos.length >= n) break;
    const ids = companeras(o).join("|");
    if (!elegidos.some((e) => companeras(e).join("|") === ids)) elegidos.push(o);
  }
  for (const o of puntuados) {
    if (elegidos.length >= Math.min(n, 4)) break;
    if (!elegidos.includes(o)) elegidos.push(o);
  }
  // Qué capa le falta para cerrar un outfit con esta prenda
  const capa = rasgos(ancla).capa;
  const faltan = faltantes([...prendas.filter((p) => p.id !== ancla.id), { ...ancla, estado: "ACTIVA" }]);
  return { outfits: elegidos, sinClima, faltan: capa ? faltan : [] };
}

/** Qué le falta al armario para poder recomendar. */
export function faltantes(prendas) {
  const activas = prendas.filter((p) => (p.estado || "ACTIVA") === "ACTIVA" && enCatalogo(p));
  const hay = (capas) => activas.some((p) => capas.includes(rasgos(p).capa));
  const out = [];
  if (!activas.some((p) => rasgos(p).camiseta)) out.push("una camiseta");
  if (!hay(["INFERIOR"])) out.push("un pantalón");
  if (!hay(["CALZADO"])) out.push("calzado");
  return out;
}

/** Texto corto del outfit para compartir o para accesibilidad. */
export function describirOutfit(o) {
  return o.lista.map((p) => nombrePrenda(p).toLowerCase()).join(", ");
}

/** Arma un outfit (con roles) a partir de ids guardados, p. ej. un favorito. */
export function outfitDesdeIds(ids, prendas) {
  const partes = {};
  ids.forEach((id) => {
    const p = prendas.find((x) => x.id === id);
    if (!p) return;
    const capa = rasgos(p).capa;
    if (capa === "BASE") partes.superior = p;
    else if (capa === "MEDIA") partes.media = p;
    else if (capa === "INFERIOR") partes.inferior = p;
    else if (capa === "EXTERIOR") partes.exterior = p;
    else if (capa === "CALZADO") partes.calzado = p;
    else if (capa === "ACCESORIO") partes.accesorio = p;
  });
  const o = armar(partes);
  return o.lista.length ? { ...o, id: claveOutfit(o.lista) } : null;
}

/** Puntúa un outfit ya armado (favoritos) con el mismo criterio del motor. */
export function puntuar(o, contexto) {
  const { analisis, paleta, animo, ocasion, valoraciones, ajustes = {} } = contexto;
  const sub = {
    clima: puntajeClima(o, analisis, contexto.clima),
    armonia: puntajeArmonia(o),
    colorimetria: puntajeColorimetria(o, paleta),
    rotacion: puntajeRotacion(o, contexto),
    animo: puntajeAnimo(o, animo, ajustes.modoBajoneado),
    ocasion: puntajeOcasion(o, ocasion),
  };
  let s = Object.entries(PESOS).reduce((acc, [k, w]) => acc + w * sub[k], 0);
  s += ajustePorValoraciones(o, valoraciones);
  return {
    ...o,
    sub,
    puntaje: clamp(s),
    abrigo: abrigoOutfit(o),
    armonia: tipoArmonia(coloresDe(o)),
    razones: razones(o, sub, contexto),
    avisos: avisos(o, analisis),
  };
}

/** Temporada de estilo de un outfit: la que marcó el usuario o la del abrigo. */
export function temporadaDe(o) {
  const conteo = {};
  o.lista.forEach((p) => (p.temporadas || []).forEach((t) => (conteo[t] = (conteo[t] || 0) + 1)));
  const marcada = Object.entries(conteo).sort((a, b) => b[1] - a[1])[0];
  if (marcada) return marcada[0];
  const a = abrigoOutfit(o);
  if (a >= 3.5) return "INVIERNO";
  if (a >= 2.5) return "OTONO";
  if (a >= 1.5) return "PRIMAVERA";
  return "VERANO";
}
