// Hora de 12 horas con a. m. / p. m. y "de la mañana / tarde / noche", para que nunca se confunda
// una alarma de las 6 de la mañana con una de las 6 de la tarde. JS puro (lo prueba scripts/probar-hora.mjs).

// 0-23 → { hora12: 1-12, pm }
export function a12(hora24) {
  return { hora12: hora24 % 12 || 12, pm: hora24 >= 12 };
}

// (1-12, pm) → 0-23.  12 a. m. = 0 (medianoche), 12 p. m. = 12 (mediodía)
export function a24(hora12, pm) {
  return (hora12 % 12) + (pm ? 12 : 0);
}

// 6, 5 → "6:05 a. m."
export function textoHora12(hora24, minuto) {
  const { hora12, pm } = a12(hora24);
  return `${hora12}:${String(minuto).padStart(2, "0")} ${pm ? "p. m." : "a. m."}`;
}

// En palabras: 0-5 madrugada, 6-11 mañana, 12 mediodía, 13-18 tarde, 19-23 noche
export function momentoDelDia(hora24, minuto = 0) {
  if (hora24 === 0 && minuto === 0) return "medianoche";
  if (hora24 === 12 && minuto === 0) return "mediodía";
  if (hora24 < 6) return "madrugada";
  if (hora24 < 12) return "mañana";
  if (hora24 < 19) return "tarde";
  return "noche";
}

// 6:30 → "6:30 de la mañana"; 12:00 → "12:00 del mediodía"; 0:00 → "12:00 de la medianoche"
export function fraseHora(hora24, minuto) {
  const { hora12 } = a12(hora24);
  const m = momentoDelDia(hora24, minuto);
  const de = m === "mediodía" ? "del" : "de la";
  return `${hora12}:${String(minuto).padStart(2, "0")} ${de} ${m}`;
}

// Suma minutos dando la vuelta al día (6:00 − 1 min = 5:59; 23:59 + 1 = 0:00)
export function sumarMinutos(hora24, minuto, delta) {
  const total = (((hora24 * 60 + minuto + delta) % 1440) + 1440) % 1440;
  return { hora: Math.floor(total / 60), minuto: total % 60 };
}
