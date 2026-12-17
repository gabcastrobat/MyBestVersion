// Prompt para pegar en la app de Gemini junto con la selfie. Así la persona
// genera la foto con el corte en su propia cuenta (gratis) y la app solo
// pone el análisis de la cara.

/**
 * @param {object} p
 * @param {string} p.corte - nombre del corte
 * @param {string} [p.detalle] - cómo se hace (del análisis)
 * @param {string} [p.porque] - por qué le favorece
 * @param {string} [p.forma] - nombre legible de la forma de la cara
 * @param {string[]} [p.rasgos]
 * @param {string} [p.cabello] - descripción del pelo actual
 */
export function armarPrompt({ corte, detalle, porque, forma, rasgos, cabello }) {
  const nombre = corte.trim();
  const sobreMi = [
    forma ? `- Forma de mi cara: ${forma.toLowerCase()}` : null,
    rasgos?.length ? `- Rasgos: ${rasgos.join(", ")}` : null,
    cabello ? `- Mi pelo actual: ${cabello}` : null,
  ].filter((l) => l !== null);

  return [
    "Te adjunto una foto mía de frente. Edítala para mostrarme cómo me vería con otro corte de pelo.",
    "",
    `Corte: «${nombre}»`,
    detalle ? `Cómo es el corte: ${detalle}` : null,
    porque ? `Por qué me favorece: ${porque}` : null,
    ...(sobreMi.length ? ["", "Sobre mí (análisis de mi cara):", ...sobreMi] : []),
    "",
    "Reglas:",
    "- Cambia SOLO el corte y el peinado.",
    "- Conserva exactamente mi identidad: misma cara, rasgos, ojos, nariz, boca, tono de piel, edad, expresión, barba, gafas y maquillaje.",
    "- Mantén mi color de pelo, salvo que el corte pida otro.",
    "- No cambies la ropa, el fondo, la luz, la pose ni el encuadre.",
    "- El pelo debe verse natural, con mi textura y mi línea de nacimiento reales, como una foto tomada al salir de la peluquería.",
    "- Fotorrealista, sin texto ni marcas de agua.",
    "",
    "Si no te llegó la foto, pídemela antes de generar la imagen.",
  ]
    .filter((l) => l !== null)
    .join("\n");
}
