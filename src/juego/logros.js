// Logros (insignias) que se desbloquean solos. JS puro.
// Cada uno da un poco de oro la primera vez. Para agregar uno nuevo basta
// con sumarlo a la lista: `cumple(p)` recibe el personaje completo.

export const LOGROS = [
  // Constancia
  {
    id: "primer_paso",
    nombre: "Primer paso",
    desc: "Cumple tu primer hábito",
    icono: "footsteps-outline",
    oro: 5,
    cumple: (p) => p.contadores.habitos >= 1,
  },
  {
    id: "habitos_50",
    nombre: "Constante",
    desc: "50 hábitos cumplidos",
    icono: "repeat-outline",
    oro: 20,
    cumple: (p) => p.contadores.habitos >= 50,
  },
  {
    id: "habitos_200",
    nombre: "Imparable",
    desc: "200 hábitos cumplidos",
    icono: "infinite-outline",
    oro: 50,
    cumple: (p) => p.contadores.habitos >= 200,
  },
  {
    id: "tareas_25",
    nombre: "Tachador",
    desc: "25 tareas completadas",
    icono: "checkmark-done-outline",
    oro: 15,
    cumple: (p) => p.contadores.tareas >= 25,
  },
  {
    id: "racha_7",
    nombre: "Semana en llamas",
    desc: "7 días seguidos activo",
    icono: "flame-outline",
    oro: 15,
    cumple: (p) => p.mejorRacha >= 7,
  },
  {
    id: "racha_30",
    nombre: "Mes de hierro",
    desc: "30 días seguidos activo",
    icono: "bonfire-outline",
    oro: 60,
    cumple: (p) => p.mejorRacha >= 30,
  },
  {
    id: "perfecto_1",
    nombre: "Día perfecto",
    desc: "Cumple todos tus hábitos diarios en un día",
    icono: "star-outline",
    oro: 10,
    cumple: (p) => p.contadores.diasPerfectos >= 1,
  },
  {
    id: "perfecto_10",
    nombre: "Perfeccionista",
    desc: "10 días perfectos",
    icono: "sparkles-outline",
    oro: 40,
    cumple: (p) => p.contadores.diasPerfectos >= 10,
  },
  // Niveles
  {
    id: "nivel_5",
    nombre: "Aprendiz",
    desc: "Llega al nivel 5",
    icono: "ribbon-outline",
    oro: 20,
    cumple: (p) => p.nivel >= 5,
  },
  {
    id: "nivel_10",
    nombre: "Guerrero",
    desc: "Llega al nivel 10",
    icono: "shield-outline",
    oro: 40,
    cumple: (p) => p.nivel >= 10,
  },
  {
    id: "nivel_20",
    nombre: "Campeón",
    desc: "Llega al nivel 20",
    icono: "trophy-outline",
    oro: 80,
    cumple: (p) => p.nivel >= 20,
  },
  // Comida
  {
    id: "primera_comida",
    nombre: "Buen provecho",
    desc: "Registra tu primera comida",
    icono: "restaurant-outline",
    oro: 5,
    cumple: (p) => p.contadores.comidas >= 1,
  },
  {
    id: "comidas_100",
    nombre: "Diario de comidas",
    desc: "100 comidas registradas",
    icono: "book-outline",
    oro: 40,
    cumple: (p) => p.contadores.comidas >= 100,
  },
  {
    id: "agua_7",
    nombre: "Hidratado",
    desc: "Cumple tu meta de agua 7 veces",
    icono: "water-outline",
    oro: 15,
    cumple: (p) => p.contadores.aguaMetas >= 7,
  },
  {
    id: "ayuno_1",
    nombre: "Primer ayuno",
    desc: "Completa un ayuno",
    icono: "timer-outline",
    oro: 10,
    cumple: (p) => p.contadores.ayunos >= 1,
  },
  {
    id: "ayuno_10",
    nombre: "Monje",
    desc: "Completa 10 ayunos",
    icono: "hourglass-outline",
    oro: 40,
    cumple: (p) => p.contadores.ayunos >= 10,
  },
  // Mente
  {
    id: "bitacoras_7",
    nombre: "Cronista",
    desc: "Escribe 7 días en tu bitácora",
    icono: "book-outline",
    oro: 15,
    cumple: (p) => (p.contadores.bitacoras ?? 0) >= 7,
  },
  {
    id: "victorias_10",
    nombre: "Resolutivo",
    desc: "Tacha 10 victorias rápidas",
    icono: "flash-outline",
    oro: 15,
    cumple: (p) => (p.contadores.victorias ?? 0) >= 10,
  },
  {
    id: "jefes_1",
    nombre: "Cazajefes",
    desc: "Vence a tu primer jefe semanal",
    icono: "skull-outline",
    oro: 10,
    cumple: (p) => (p.contadores.jefes ?? 0) >= 1,
  },
  {
    id: "jefes_4",
    nombre: "Un mes invicto",
    desc: "Vence 4 jefes semanales",
    icono: "shield-checkmark-outline",
    oro: 30,
    cumple: (p) => (p.contadores.jefes ?? 0) >= 4,
  },
  // Tienda y vida
  {
    id: "primer_canje",
    nombre: "Te lo ganaste",
    desc: "Canjea tu primera recompensa",
    icono: "gift-outline",
    oro: 5,
    cumple: (p) => p.contadores.canjes >= 1,
  },
  {
    id: "fenix",
    nombre: "Fénix",
    desc: "Te quedaste sin vida y volviste",
    icono: "refresh-circle-outline",
    oro: 10,
    cumple: (p) => p.contadores.muertes >= 1,
  },
];

/** Logros que se cumplen ahora y todavía no estaban desbloqueados. */
export function revisarLogros(p) {
  return LOGROS.filter((l) => !p.logros?.[l.id] && l.cumple(p));
}
