import { colors } from "../constants/colors";

// Un color por "calendario", como en Google Calendar (y los mismos que usa
// la vista Mes: hábito = lila, tarea programada = rosado).
export const CALENDARIOS = {
  tarea: { color: "#FF7AC6", label: "Tareas", icono: "checkmark-circle-outline" },
  habito: { color: colors.accent, label: "Hábitos", icono: "repeat-outline" },
  midia: { color: "#FFD36E", label: "Mi día", icono: "sunny-outline" },
};

// Alto de una hora en la grilla (px)
export const ALTO_HORA = 56;
