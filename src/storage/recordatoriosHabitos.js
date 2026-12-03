import * as Notifications from "expo-notifications";
import { cancelarRecordatorio, programarRecordatorio } from "./notificaciones";
import { getPlan } from "./plan";

// Recordatorios de los hábitos. El id del hábito es el id de la notificación
// (o "<id>-d<dia>" si tiene días fijos, ver programarRecordatorio).

/** Deja el recordatorio de UN hábito igual a como está en el plan. */
export async function sincronizarRecordatorioHabito(plan, id) {
  await cancelarRecordatorio(id);
  const h = plan.habitos.find((x) => x.id === id);
  if (h?.hora && h.estado === "activo") {
    await programarRecordatorio(h.id, h.nombre, h.hora, h.diasProgramados);
  }
}

/**
 * Rehace TODOS los recordatorios de hábitos desde el plan guardado. Se usa
 * cuando el plan llega de otro dispositivo: un hábito creado, editado o
 * borrado allá también cambia sus avisos aquí.
 */
export async function reprogramarRecordatoriosHabitos() {
  try {
    await cancelarRecordatoriosHabitos();
    const plan = await getPlan();
    for (const h of plan.habitos) {
      if (h.hora && h.estado === "activo") {
        await programarRecordatorio(h.id, h.nombre, h.hora, h.diasProgramados);
      }
    }
  } catch (e) {
    console.log("Error reprogramando recordatorios de hábitos:", e);
  }
}

/** Cancela todos los avisos de hábitos (ej: al cerrar sesión). */
export async function cancelarRecordatoriosHabitos() {
  // Los avisos de hábitos llevan `rutinaId` en data: así se cancelan también
  // los de hábitos que ya no existen.
  const programadas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    programadas
      .filter((n) => n.content?.data?.rutinaId)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}
