// Montos escritos a mano → número.
//
// En Colombia el punto separa miles ("15.000") y la coma los decimales
// ("15.000,50"), pero el teclado numérico de muchos celulares solo trae el
// punto, así que "15.50" también tiene que entenderse como 15,5.
//
//   "15.000"     → 15000      "1.500.000" → 1500000
//   "15000,50"   → 15000.5    "15.50"     → 15.5
//   "$ 20 000"   → 20000      "abc"       → NaN
export function parseMonto(texto) {
  const limpio = String(texto ?? "").replace(/[\s$]/g, "");
  if (!limpio) return NaN;
  let normal;
  if (limpio.includes(",")) {
    // Con coma: los puntos son miles y la coma es el decimal
    normal = limpio.replace(/\./g, "").replace(",", ".");
  } else {
    const partes = limpio.split(".");
    // Un solo punto con 1 o 2 cifras después = decimal; si no, son miles
    normal =
      partes.length === 2 && partes[1].length > 0 && partes[1].length <= 2
        ? limpio
        : partes.join("");
  }
  return /^\d+(\.\d+)?$/.test(normal) ? Number(normal) : NaN;
}

// Número → texto para precargar un campo al editar: 15000 → "15000",
// 15.5 → "15,5". Sin separador de miles a propósito: así no depende de cómo
// formatee el motor JS y parseMonto lo vuelve a leer igual.
export function montoParaEditar(n) {
  return String(Number(n) || 0).replace(".", ",");
}
