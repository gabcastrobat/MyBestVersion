import { totalesDelDia } from "../comida/calculos";
import { getResumenPorFecha } from "../storage/actividades";
import { getBitacoras } from "../storage/bitacoras";
import { getComida } from "../storage/comida";
import { getGastos } from "../storage/gastos";
import { getTareas } from "../storage/tareas";
import { fechaLocal } from "../utils/fechas";
import { programadasPorFecha } from "../utils/tareasProgramadas";
import { useCargaEnFoco } from "./useCargaEnFoco";

// Junta en el calendario todo lo que pasó cada día: lo completado (hábitos,
// tareas, entrenos), las bitácoras, las comidas y los gastos.
//
// resumen:     { "2026-11-06": { habito: 2, tarea: 1, bitacora: 1, comida: 3 } }
// dias:        { "2026-11-06": { bitacoras: [...], kcal, comidas, gasto } }
// programadas: { "2026-12-10": [tarea, ...] }  → tareas pendientes con fecha
//   (van aparte de `resumen` a propósito: el mapa de calor suma lo que hay en
//   `resumen`, y una tarea por hacer no es algo hecho)
async function leer() {
  const [resumen, bitacoras, comida, gastos, tareas] = await Promise.all([
    getResumenPorFecha(),
    getBitacoras(),
    getComida(),
    getGastos(),
    getTareas(),
  ]);
  const dias = {};
  const dia = (f) => (dias[f] ??= { bitacoras: [], kcal: 0, comidas: 0, gasto: 0 });
  const sumar = (f, tipo) => {
    resumen[f] ??= {};
    resumen[f][tipo] = (resumen[f][tipo] ?? 0) + 1;
  };

  // Las rutinas viejas ahora son hábitos: se cuentan juntas
  for (const conteo of Object.values(resumen)) {
    if (conteo.rutina) {
      conteo.habito = (conteo.habito ?? 0) + conteo.rutina;
      delete conteo.rutina;
    }
  }
  for (const b of bitacoras) {
    dia(b.fecha).bitacoras.push(b);
    sumar(b.fecha, "bitacora");
  }
  for (const [f, d] of Object.entries(comida.dias)) {
    if (!d.comidas?.length) continue;
    dia(f).comidas = d.comidas.length;
    dia(f).kcal = Math.round(totalesDelDia(d).calorias);
    sumar(f, "comida");
  }
  for (const g of gastos) {
    const f = fechaLocal(new Date(g.fecha));
    dia(f).gasto += Number(g.monto) || 0;
  }
  return { resumen, dias, programadas: programadasPorFecha(tareas) };
}

export function useResumenCalendario() {
  const { datos } = useCargaEnFoco(leer, { resumen: {}, dias: {}, programadas: {} });
  return datos;
}
