// Datos de la semana para el resumen con IA. JS puro (se prueba con node).
//
// Solo salen números y nombres cortos (hábitos, tareas, categorías). El
// texto de las bitácoras NUNCA se manda: de ellas solo va el ánimo.

import { totalesDelDia } from "../comida/calculos.js";
import { tocaElDia } from "../juego/reglas.js";
import { diaAnterior, fechaLocal } from "../utils/fechas.js";

/** Los 7 días que terminan en `hasta` ("YYYY-MM-DD"), del más viejo al más nuevo. */
export function ultimos7(hasta) {
  const dias = [hasta];
  while (dias.length < 7) dias.unshift(diaAnterior(dias[0]));
  return dias;
}

const corto = (t, n = 60) => String(t ?? "").trim().slice(0, n);

/**
 * @param {object} fuentes { habitos, actividades, comida, gastos, bitacoras, enfoques, personaje }
 * @param {string} hasta   último día incluido ("YYYY-MM-DD")
 */
export function armarDatosSemana(fuentes, hasta) {
  const { habitos = [], actividades = [], comida, gastos = [], bitacoras = [] } = fuentes;
  const { enfoques = [], personaje = null } = fuentes;
  const dias = ultimos7(hasta);
  const desde = dias[0];
  const enRango = (f) => f >= desde && f <= hasta;
  const desdeAnterior = ultimos7(diaAnterior(desde))[0];
  const enAnterior = (f) => f >= desdeAnterior && f < desde;

  // Hábitos: cuántos días se hicieron y cuántos tocaban
  const listaHabitos = habitos
    .filter((h) => h.estado === "activo")
    .slice(0, 12)
    .map((h) => {
      const hechos = dias.filter((f) => h.dias?.[f]).length;
      const conDiasFijos = !!h.diasProgramados?.length;
      const diario = conDiasFijos || (h.metaSemanal ?? 7) >= 7;
      return {
        nombre: corto(h.nombre, 40),
        hechos,
        meta: diario ? dias.filter((f) => tocaElDia(h, f)).length : (h.metaSemanal ?? 7),
        ancla: !!h.ancla,
      };
    });

  const acts = actividades.filter((a) => enRango(a.fecha));
  const tareas = acts.filter((a) => a.tipo === "tarea");

  // Comida: solo los días con algo registrado
  const diasComida = comida
    ? dias.filter((f) => comida.dias?.[f]?.comidas?.length)
    : [];
  const kcal = diasComida.map((f) => totalesDelDia(comida.dias[f]).calorias);
  const metaAgua = comida?.metas?.aguaMl ?? 0;

  // Gastos de esta semana vs la anterior
  const fechaGasto = (g) => fechaLocal(new Date(g.fecha));
  const gastosSemana = gastos.filter((g) => enRango(fechaGasto(g)));
  const porCategoria = {};
  for (const g of gastosSemana) {
    porCategoria[g.categoria || "Otro"] =
      (porCategoria[g.categoria || "Otro"] ?? 0) + (Number(g.monto) || 0);
  }
  const suma = (lista) => lista.reduce((s, g) => s + (Number(g.monto) || 0), 0);

  // Ánimo (de las bitácoras solo sale esto)
  const bitSemana = bitacoras.filter((b) => enRango(b.fecha));
  const animos = {};
  for (const b of bitSemana) if (b.animo) animos[b.animo] = (animos[b.animo] ?? 0) + 1;

  const ses = enfoques.filter((s) => enRango(s.fecha));

  return {
    desde,
    hasta,
    habitos: listaHabitos,
    tareas: {
      completadas: tareas.length,
      ejemplos: tareas.slice(-6).map((t) => corto(t.nombre, 50)),
    },
    entrenos: acts.filter((a) => a.tipo === "entreno").length,
    enfoque: { bloques: ses.length, minutos: ses.reduce((s, x) => s + (x.minutos || 0), 0) },
    comida: {
      diasRegistrados: diasComida.length,
      promedioKcal: kcal.length ? Math.round(kcal.reduce((a, b) => a + b, 0) / kcal.length) : 0,
      metaKcal: comida?.metas?.calorias ?? 0,
      diasMetaAgua: metaAgua
        ? dias.filter((f) => (comida?.dias?.[f]?.aguaMl ?? 0) >= metaAgua).length
        : 0,
    },
    gastos: {
      total: Math.round(suma(gastosSemana)),
      semanaAnterior: Math.round(suma(gastos.filter((g) => enAnterior(fechaGasto(g))))),
      topCategorias: Object.entries(porCategoria)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([categoria, total]) => ({ categoria: corto(categoria, 20), total: Math.round(total) })),
    },
    bitacoras: { escritas: bitSemana.length, animos },
    juego: personaje
      ? {
          nivel: personaje.nivel,
          rachaDias: personaje.racha,
          jefe: personaje.jefe
            ? { nombre: personaje.jefe.nombre, vencido: !!personaje.jefe.vencidoEn }
            : null,
        }
      : null,
  };
}
