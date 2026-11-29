// Clima → abrigo requerido y temporada de estilo (JS puro, §5.2).

/** Nivel de abrigo requerido (1-5) y temporada equivalente (§5.2). */
export function analizarClima(clima, ajusteAbrigo = 0) {
  const tMax = clima.tempAparenteMax;
  const tMin = clima.tempAparenteMin;
  // Se usa una temperatura "del día" entre la máx y la mín: en Pasto la
  // mañana es fría aunque el mediodía no.
  const tDia = tMax * 0.6 + tMin * 0.4;
  let abrigo;
  let temporada;
  if (tDia < 10) {
    abrigo = 5;
    temporada = "INVIERNO";
  } else if (tDia < 14) {
    abrigo = 4;
    temporada = "INVIERNO";
  } else if (tDia < 18) {
    abrigo = 3;
    temporada = "OTONO";
  } else if (tDia < 23) {
    abrigo = 2;
    temporada = "PRIMAVERA";
  } else {
    abrigo = 1;
    temporada = "VERANO";
  }
  abrigo = Math.max(1, Math.min(5, abrigo + ajusteAbrigo));
  return {
    abrigoRequerido: abrigo,
    temporada,
    porCapas: tMax - tMin >= 8,
    lluvia: clima.probLluvia >= 50,
    lluviaFuerte: clima.probLluvia >= 70,
    solFuerte: clima.uvMax >= 8,
    tDia,
  };
}

