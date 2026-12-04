import { reprogramarTareas } from "../storage/recordatoriosOrganizar";
import {
  deleteTarea,
  getTareas,
  resetDiarioSiNecesario,
  saveTarea,
  toggleTarea,
  updateTarea,
} from "../storage/tareas";
import { useCargaEnFoco } from "./useCargaEnFoco";

// Antes de leer se aplica el reset diario (se limpian las completadas de días
// anteriores; quedan en el historial de actividades).
async function leerTareas() {
  await resetDiarioSiNecesario();
  return getTareas();
}

// Después de cada cambio se rehacen los avisos de tareas programadas:
// completar una la silencia, desmarcarla la vuelve a programar, y editar la
// fecha u hora mueve el aviso. (Va sin await: la lista no espera a las
// notificaciones.)
export function useTareas() {
  const {
    datos: tareas,
    setDatos: setTareas,
    cargando,
    error,
    reintentar,
  } = useCargaEnFoco(leerTareas, []);

  async function agregar(tarea) {
    const nueva = await saveTarea(tarea);
    setTareas((prev) => [...prev, nueva]);
    if (nueva.avisar) reprogramarTareas();
    return nueva;
  }

  async function toggle(id) {
    setTareas(await toggleTarea(id));
    reprogramarTareas();
  }

  async function editar(id, cambios) {
    setTareas(await updateTarea(id, cambios));
    reprogramarTareas();
  }

  async function eliminar(id) {
    setTareas(await deleteTarea(id));
    reprogramarTareas();
  }

  return { tareas, cargando, error, reintentar, agregar, toggle, editar, eliminar };
}
