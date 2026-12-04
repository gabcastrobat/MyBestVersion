import { getMiDia } from "../storage/miDia";
import { getPlan } from "../storage/plan";
import { getTareas } from "../storage/tareas";
import { useCargaEnFoco } from "./useCargaEnFoco";

// Lo que necesitan las vistas Día / Semana / Agenda del calendario: los datos
// crudos con hora. src/calendario/eventos.js los convierte en bloques.
async function leer() {
  const [tareas, plan, miDia] = await Promise.all([getTareas(), getPlan(), getMiDia()]);
  return { tareas, plan, miDia };
}

export function useEventosCalendario() {
  const { datos } = useCargaEnFoco(leer, { tareas: [], plan: null, miDia: null });
  return datos;
}
