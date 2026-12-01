// Metas diarias de nutrición (JS puro: sin React ni almacenamiento).

export const ACTIVIDAD = {
  sedentario: { nombre: "Sedentario", sub: "Casi no hago ejercicio", factor: 1.2 },
  ligero: { nombre: "Ligero", sub: "1-3 días por semana", factor: 1.375 },
  moderado: { nombre: "Moderado", sub: "3-5 días por semana", factor: 1.55 },
  activo: { nombre: "Activo", sub: "6-7 días por semana", factor: 1.725 },
  muy_activo: { nombre: "Muy activo", sub: "Trabajo físico o doble turno", factor: 1.9 },
};

export const OBJETIVOS = {
  bajar: { nombre: "Bajar de peso", ajuste: -500 },
  mantener: { nombre: "Mantenerme", ajuste: 0 },
  subir: { nombre: "Ganar masa", ajuste: 300 },
};

/**
 * Metas diarias a partir del perfil. Mifflin-St Jeor para el gasto basal,
 * por el factor de actividad, ±déficit según el objetivo. Nunca baja de un
 * mínimo seguro (1200 kcal mujeres, 1500 hombres): nada de dietas extremas.
 */
export function calcularMetas({ sexo, edad, alturaCm, pesoKg, actividad, objetivo }) {
  const basal =
    10 * pesoKg + 6.25 * alturaCm - 5 * edad + (sexo === "hombre" ? 5 : -161);
  const gasto = basal * (ACTIVIDAD[actividad]?.factor ?? 1.375);
  const minimo = sexo === "hombre" ? 1500 : 1200;
  const calorias = Math.round(Math.max(minimo, gasto + (OBJETIVOS[objetivo]?.ajuste ?? 0)) / 10) * 10;

  const proteina = Math.round(pesoKg * (objetivo === "mantener" ? 1.6 : 2));
  const grasa = Math.round((calorias * 0.27) / 9);
  const carbohidratos = Math.max(0, Math.round((calorias - proteina * 4 - grasa * 9) / 4));
  const aguaMl = Math.round((pesoKg * 35) / 250) * 250;
  return { calorias, proteina, carbohidratos, grasa, aguaMl };
}

