// Ciencia del color del Armario: sRGB ↔ CIELAB ↔ LCh, distancia ΔE2000,
// neutros y k-means para sacar los colores dominantes de una foto.
// Todo es JS puro (sin React), así se puede probar con node.

export function hexARgb(hex) {
  const h = String(hex || "#808080").replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbAHex(r, g, b) {
  const c = (v) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

function lineal(v) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function noLineal(v) {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return c * 255;
}

// Blanco de referencia D65
const XN = 0.95047;
const YN = 1.0;
const ZN = 1.08883;

export function rgbALab(r, g, b) {
  const R = lineal(r);
  const G = lineal(g);
  const B = lineal(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / XN;
  const y = (R * 0.2126 + G * 0.7152 + B * 0.0722) / YN;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / ZN;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labARgb(L, a, b) {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const x = inv(fx) * XN;
  const y = inv(fy) * YN;
  const z = inv(fz) * ZN;
  const R = x * 3.2406 + y * -1.5372 + z * -0.4986;
  const G = x * -0.9689 + y * 1.8758 + z * 0.0415;
  const B = x * 0.0557 + y * -0.204 + z * 1.057;
  return [noLineal(R), noLineal(G), noLineal(B)];
}

export function hexALab(hex) {
  return rgbALab(...hexARgb(hex));
}

/** LCh: L luminosidad (0-100), C croma, h tono en grados (0-360). */
export function hexALch(hex) {
  const [L, a, b] = hexALab(hex);
  const C = Math.sqrt(a * a + b * b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

/** Diferencia de tono más corta entre dos ángulos (0-180). */
export function difTono(h1, h2) {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
}

/** ΔE2000 (CIEDE2000) entre dos colores Lab. */
export function deltaE2000(lab1, lab2) {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const hp = (a, b) => {
    if (a === 0 && b === 0) return 0;
    const h = Math.atan2(b, a) / rad;
    return h < 0 ? h + 360 : h;
  };
  const h1p = hp(a1p, b1);
  const h2p = hp(a2p, b2);
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lpm = (L1 + L2) / 2;
  const Cpm = (C1p + C2p) / 2;
  let hpm = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hpm += h1p + h2p < 360 ? 360 : -360;
    hpm /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hpm - 30) * rad) +
    0.24 * Math.cos(2 * hpm * rad) +
    0.32 * Math.cos((3 * hpm + 6) * rad) -
    0.2 * Math.cos((4 * hpm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hpm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lpm - 50) ** 2) / Math.sqrt(20 + (Lpm - 50) ** 2);
  const Sc = 1 + 0.045 * Cpm;
  const Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt(
    (dLp / Sl) ** 2 +
      (dCp / Sc) ** 2 +
      (dHp / Sh) ** 2 +
      Rt * (dCp / Sc) * (dHp / Sh),
  );
}

export function deltaEHex(h1, h2) {
  return deltaE2000(hexALab(h1), hexALab(h2));
}

/**
 * ¿Es un neutro? Gris, blanco y negro (croma bajo) más los "neutros de moda":
 * beige, camel, azul marino y denim.
 */
export function esNeutro(hex) {
  const { L, C, h } = hexALch(hex);
  if (C < 12) return true;
  // Beige / camel / topo: tono cálido apagado
  if (h >= 40 && h <= 95 && C < 32 && L > 35) return true;
  // Azul marino: azul muy oscuro
  if (h >= 240 && h <= 300 && L < 28) return true;
  // Denim: azul medio poco saturado
  if (h >= 240 && h <= 290 && C < 35 && L >= 28 && L <= 60) return true;
  // Café oscuro / chocolate
  if (h >= 20 && h <= 80 && L < 30 && C < 30) return true;
  return false;
}

/** Aclara (+) u oscurece (-) un color en Lab; útil para sombras del maniquí. */
export function ajustarLuz(hex, deltaL) {
  const [L, a, b] = hexALab(hex);
  const nuevo = Math.max(0, Math.min(100, L + deltaL));
  return rgbAHex(...labARgb(nuevo, a, b));
}

/** Color de texto legible (blanco o negro) sobre un fondo dado. */
export function textoSobre(hex) {
  const { L } = hexALch(hex);
  return L > 62 ? "#111111" : "#FFFFFF";
}

// ---------------------------------------------------------------------------
// k-means en CIELAB
// ---------------------------------------------------------------------------

function dist2(p, q) {
  return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
}

/**
 * Agrupa puntos Lab en k colores. Inicialización k-means++ determinista
 * (semilla fija) para que la misma foto dé siempre los mismos colores.
 */
export function kmeansLab(puntos, k = 4, iteraciones = 12) {
  if (puntos.length === 0) return [];
  k = Math.min(k, puntos.length);
  let semilla = 7;
  const azar = () => {
    semilla = (semilla * 16807) % 2147483647;
    return (semilla - 1) / 2147483646;
  };
  const centros = [puntos[Math.floor(azar() * puntos.length)].slice()];
  while (centros.length < k) {
    const d = puntos.map((p) => Math.min(...centros.map((c) => dist2(p, c))));
    const total = d.reduce((s, v) => s + v, 0);
    if (total === 0) break;
    let r = azar() * total;
    let i = 0;
    while (r > d[i] && i < d.length - 1) {
      r -= d[i];
      i++;
    }
    centros.push(puntos[i].slice());
  }
  let asignacion = new Array(puntos.length).fill(0);
  for (let it = 0; it < iteraciones; it++) {
    asignacion = puntos.map((p) => {
      let mejor = 0;
      let dm = Infinity;
      centros.forEach((c, j) => {
        const dd = dist2(p, c);
        if (dd < dm) {
          dm = dd;
          mejor = j;
        }
      });
      return mejor;
    });
    centros.forEach((c, j) => {
      const miembros = puntos.filter((_, i) => asignacion[i] === j);
      if (miembros.length === 0) return;
      for (let d = 0; d < 3; d++) {
        c[d] = miembros.reduce((s, m) => s + m[d], 0) / miembros.length;
      }
    });
  }
  return centros
    .map((c, j) => ({
      lab: c,
      proporcion: asignacion.filter((a) => a === j).length / puntos.length,
    }))
    .filter((g) => g.proporcion > 0)
    .sort((a, b) => b.proporcion - a.proporcion);
}

/**
 * Colores dominantes de una imagen ya decodificada (RGBA, fila a fila).
 * Estima el fondo con el borde de la foto y descarta los píxeles parecidos,
 * así el color que sale es el de la prenda y no el de la cama o el piso.
 *
 * @returns {{hex: string, proporcion: number}[]} ordenado de mayor a menor
 */
export function coloresDominantes(rgba, ancho, alto, k = 4) {
  const lab = [];
  const borde = [];
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      if (rgba[i + 3] !== undefined && rgba[i + 3] < 128) continue;
      const p = rgbALab(rgba[i], rgba[i + 1], rgba[i + 2]);
      const enBorde =
        x < 2 || y < 2 || x >= ancho - 2 || y >= alto - 2;
      if (enBorde) borde.push(p);
      lab.push({ p, x, y });
    }
  }
  // Fondo = color más frecuente del borde (si el borde es bastante uniforme)
  // (mediana por canal: robusta al ruido del JPEG)
  let fondo = null;
  if (borde.length > 0) {
    const mediana = [0, 1, 2].map((d) => {
      const v = borde.map((p) => p[d]).sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    });
    const parecidos = borde.filter((p) => deltaE2000(p, mediana) < 10).length;
    if (parecidos / borde.length > 0.55) fondo = mediana;
  }
  let prenda = lab;
  if (fondo) {
    const sinFondo = lab.filter(({ p }) => deltaE2000(p, fondo) > 14);
    // Si quitar el fondo deja casi nada, la prenda llena la foto: no se quita
    if (sinFondo.length > lab.length * 0.12) prenda = sinFondo;
  }
  // El centro pesa doble: ahí suele estar la prenda
  const puntos = [];
  prenda.forEach(({ p, x, y }) => {
    puntos.push(p);
    const cx = Math.abs(x / ancho - 0.5);
    const cy = Math.abs(y / alto - 0.5);
    if (cx < 0.25 && cy < 0.25) puntos.push(p);
  });
  // Une grupos casi iguales (sombras del mismo color: ΔE < 9)
  const unidos = [];
  kmeansLab(puntos, k).forEach((g) => {
    const igual = unidos.find((u) => deltaE2000(u.lab, g.lab) < 9);
    if (igual) igual.proporcion += g.proporcion;
    else unidos.push({ ...g });
  });
  return unidos
    .sort((a, b) => b.proporcion - a.proporcion)
    .filter((g) => g.proporcion >= 0.07)
    .map((g) => ({
      hex: rgbAHex(...labARgb(...g.lab)),
      proporcion: Math.round(g.proporcion * 100) / 100,
    }));
}
