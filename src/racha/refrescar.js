import { AppState } from "react-native";
import { cancelarRecordatoriosRacha, reprogramarRecordatoriosRacha } from "../storage/recordatoriosRacha";
import { escucharEscrituras } from "../sync/almacen";
import { actualizarWidgets } from "../widgets/actualizar";

// Mantiene al día lo que depende de la racha fuera de la app: los avisos
// programados y los widgets de la pantalla de inicio.
//
// Se dispara cuando cambia algo que mueve la racha (hábitos, tareas, el
// historial), al volver a la app y cuando llegan datos de otro dispositivo.
// Espera un momento antes de rehacer todo: marcar 3 hábitos seguidos
// termina en UNA sola reprogramación.

const ESPERA_MS = 800;
// Claves que cambian la racha o el avance de hoy
const CLAVES = /^(plan_mejora|tareas|actividades_\d{4})$/;

let temporizador = null;

/** Reprograma avisos y redibuja widgets (agrupando llamadas seguidas). */
export function refrescarRacha() {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => {
    reprogramarRecordatoriosRacha();
    actualizarWidgets();
  }, ESPERA_MS);
}

/**
 * Empieza a vigilar cambios. Devuelve la función para dejar de vigilar.
 * Se usa una vez, en app/_layout.tsx, mientras hay sesión.
 */
export function vigilarRacha() {
  const dejarDeEscuchar = escucharEscrituras((clave) => {
    if (CLAVES.test(clave)) refrescarRacha();
  });
  // Al volver a la app puede ser otro día: el aviso de hoy y el widget
  // tienen que decir la racha nueva
  const sub = AppState.addEventListener("change", (s) => {
    if (s === "active") refrescarRacha();
  });
  return () => {
    clearTimeout(temporizador);
    dejarDeEscuchar();
    sub.remove();
  };
}

/** Al cerrar sesión: sin avisos de racha y widgets en "inicia sesión". */
export async function limpiarRacha() {
  clearTimeout(temporizador);
  await cancelarRecordatoriosRacha().catch(() => {});
  await actualizarWidgets();
}
