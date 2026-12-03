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
  }

  async function toggle(id) {
    setTareas(await toggleTarea(id));
  }

  async function editar(id, cambios) {
    setTareas(await updateTarea(id, cambios));
  }

  async function eliminar(id) {
    setTareas(await deleteTarea(id));
  }

  return { tareas, cargando, error, reintentar, agregar, toggle, editar, eliminar };
}
