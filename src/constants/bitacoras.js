// Catálogos de la sección Bitácoras: ánimos, etiquetas y preguntas guía.

// Ánimo del día, de mejor a peor. `color` pinta la barrita de cada tarjeta
// y los puntos del resumen semanal.
export const ANIMOS = [
  { clave: "genial", emoji: "🤩", nombre: "Genial", color: "#44ff88" },
  { clave: "bien", emoji: "🙂", nombre: "Bien", color: "#9be564" },
  { clave: "normal", emoji: "😐", nombre: "Normal", color: "#ffd166" },
  { clave: "bajo", emoji: "😔", nombre: "Bajo", color: "#ffaa00" },
  { clave: "mal", emoji: "😣", nombre: "Mal", color: "#ff6b6b" },
];

export const ANIMO_POR_CLAVE = Object.fromEntries(
  ANIMOS.map((a) => [a.clave, a]),
);

// Etiquetas para clasificar una entrada (opcionales, se pueden marcar varias)
export const ETIQUETAS = [
  { clave: "gratitud", nombre: "Gratitud", icono: "heart-outline" },
  { clave: "logro", nombre: "Logro", icono: "trophy-outline" },
  { clave: "aprendizaje", nombre: "Aprendizaje", icono: "bulb-outline" },
  { clave: "reto", nombre: "Reto", icono: "flash-outline" },
  { clave: "idea", nombre: "Idea", icono: "sparkles-outline" },
  { clave: "desahogo", nombre: "Desahogo", icono: "cloud-outline" },
];

export const ETIQUETA_POR_CLAVE = Object.fromEntries(
  ETIQUETAS.map((e) => [e.clave, e]),
);

// Para cuando la hoja en blanco intimida: una pregunta que se puede
// insertar en el texto con un toque.
export const PREGUNTAS = [
  "¿Qué salió bien hoy?",
  "¿Qué aprendiste hoy?",
  "¿Por qué tres cosas estás agradecido?",
  "¿Qué te sacó de tu zona de confort?",
  "¿Qué harías distinto si repitieras el día?",
  "¿Qué te dio energía y qué te la quitó?",
  "¿Qué pequeña victoria quieres recordar?",
  "¿Qué te está rondando la cabeza?",
  "¿Cómo se acercó hoy tu mejor versión?",
  "¿Qué quieres que pase mañana?",
];
