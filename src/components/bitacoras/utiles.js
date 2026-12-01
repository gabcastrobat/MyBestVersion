import { ANIMOS } from "../../constants/bitacoras";
import { diaAnterior, hoy } from "../../utils/fechas";

// "YYYY-MM-DD" → Date local (a medianoche)
export function aDate(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
}

// Encabezado de cada día en la lista: "Hoy", "Ayer" o "lunes, 30 de noviembre"
export function etiquetaDia(fecha) {
  const h = hoy();
  if (fecha === h) return "Hoy";
  if (fecha === diaAnterior(h)) return "Ayer";
  const d = aDate(fecha);
  const mismoAnio = d.getFullYear() === new Date().getFullYear();
  const txt = d.toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(mismoAnio ? {} : { year: "numeric" }),
  });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

export function horaCorta(iso) {
  return new Date(iso).toLocaleTimeString("es-CO", {
    hour: "numeric",
    minute: "2-digit",
  });
}

// Días seguidos con al menos una entrada. Si hoy todavía no escribiste,
// la racha cuenta desde ayer (no se rompe hasta que termine el día).
export function calcularRacha(bitacoras) {
  const dias = new Set(bitacoras.map((b) => b.fecha));
  let dia = hoy();
  if (!dias.has(dia)) dia = diaAnterior(dia);
  let racha = 0;
  while (dias.has(dia)) {
    racha++;
    dia = diaAnterior(dia);
  }
  return racha;
}

// El ánimo que más se repite en una lista de entradas (o null)
export function animoFrecuente(bitacoras) {
  const conteo = {};
  for (const b of bitacoras) {
    if (b.animo) conteo[b.animo] = (conteo[b.animo] ?? 0) + 1;
  }
  let mejor = null;
  // Recorre ANIMOS en orden: si hay empate gana el más positivo
  for (const a of ANIMOS) {
    if ((conteo[a.clave] ?? 0) > (conteo[mejor?.clave] ?? 0)) mejor = a;
  }
  return mejor;
}

export function contarPalabras(texto) {
  const t = texto.trim();
  return t ? t.split(/\s+/).length : 0;
}
