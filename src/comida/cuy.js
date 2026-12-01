// El cuy como compañero de comidas (como el mapache de BitePal): reacciona a
// lo que registras, celebra lo pequeño y NUNCA regaña. No hay comidas
// "buenas" ni "malas": solo información para decidir mejor.
// JS puro: devuelve la clave de la imagen; la pantalla hace el require.

import { dentroDeMeta } from "./calculos.js";

const CONSEJOS = [
  "Empieza el plato por la proteína: llena más y aguanta hasta la siguiente comida.",
  "Un vaso de agua antes de comer ayuda a notar cuándo ya estás lleno.",
  "No hace falta pesar todo: la palma de tu mano es una buena porción de proteína.",
  "Si un día te pasaste, el siguiente no es para compensar: es para seguir normal.",
  "Las frutas enteras llenan más que en jugo, aunque tengan lo mismo.",
  "Dormir poco sube el hambre al día siguiente. Dormir también es nutrición.",
  "Registrar algo aproximado vale más que no registrar nada.",
  "Las verduras ocupan espacio en el plato con muy pocas calorías.",
  "Comer despacio da tiempo a que el cuerpo avise que ya está.",
  "El café o el té sin azúcar sí cuentan para el agua del día.",
  "Un snack con proteína (huevo, yogur, queso) aguanta más que uno solo de harina.",
  "La constancia gana: mejor 80 % de días bien que 3 días perfectos y abandonar.",
];

/** Consejo del día: cambia cada día y es el mismo todo ese día. */
export function consejoDelDia(fecha) {
  const n = fecha.split("-").reduce((s, x) => s + Number(x), 0);
  return CONSEJOS[n % CONSEJOS.length];
}

/**
 * Qué dice el cuy según cómo va el día.
 * @returns {{ img: "agua"|"cuerda"|"pesas"|"boxeando", titulo, texto }}
 */
export function mensajeCuyComida({
  dia,
  totales,
  metas,
  ultima,
  hora = new Date().getHours(),
}) {
  const comidas = dia?.comidas?.length ?? 0;
  const agua = dia?.aguaMl ?? 0;
  const restante = metas.calorias - totales.calorias;

  // Recién registraste algo: reacción a esa comida
  if (ultima) {
    if (ultima.items.reduce((s, i) => s + (i.proteina || 0), 0) >= 25) {
      return {
        img: "pesas",
        titulo: "¡Buena dosis de proteína! 💪",
        texto: `${ultima.nombre} te va a mantener lleno un buen rato.`,
      };
    }
    if (restante < 0) {
      return {
        img: "agua",
        titulo: "Anotado, sin drama",
        texto:
          "Hoy pasaste un poco la meta. Mañana sigues normal, no hace falta compensar.",
      };
    }
    return {
      img: "cuerda",
      titulo: "¡Anotado! ✍️",
      texto: `Te quedan unas ${Math.round(restante)} kcal para hoy.`,
    };
  }

  if (comidas === 0) {
    if (hora >= 14) {
      return {
        img: "agua",
        titulo: "¿Ya comiste algo?",
        texto:
          "Si se te pasó anotar, no pasa nada: toma una foto de lo próximo que comas.",
      };
    }
    return {
      img: "agua",
      titulo: "Empecemos el día",
      texto: "Toma una foto de tu desayuno y yo hago las cuentas.",
    };
  }
  if (dentroDeMeta(totales, metas)) {
    return {
      img: "boxeando",
      titulo: "¡En la meta! 🥊",
      texto: "Tus calorías de hoy quedaron justo donde querías.",
    };
  }
  if (agua < metas.aguaMl / 2 && hora >= 15) {
    return {
      img: "agua",
      titulo: "Un vaso de agua, porfa",
      texto: "Vas por menos de la mitad de tu meta de agua.",
    };
  }
  if (restante < 0) {
    return {
      img: "cuerda",
      titulo: "Día con más energía",
      texto:
        "Te pasaste un poco y está bien. Lo importante es seguir anotando.",
    };
  }
  return {
    img: "cuerda",
    titulo: "Vas bien",
    texto: `Llevas ${comidas} comida${comidas === 1 ? "" : "s"} y te quedan ${Math.round(restante)} kcal.`,
  };
}
