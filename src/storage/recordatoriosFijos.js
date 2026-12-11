import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { pesos } from "../billetera/calculo";
import { proximaFecha } from "../billetera/fijos";
import { crearCola } from "../utils/cola";
import { hoy } from "../utils/fechas";
import { getBilletera } from "./billetera";
import { CHANNEL_ID } from "./notificaciones";

// Aviso de gastos fijos: el día ANTERIOR al pago, a las 9:00 a. m.
// ("Mañana se paga Arriendo · $900.000"). Un aviso suelto (DATE) por fijo,
// id "fijo:<id>", que se rehace al abrir la app, al cambiar un fijo y cuando
// llegan datos de otro celular: siempre apunta al próximo pago.

const PREFIJO = "fijo:";
const HORA = 9;

const enSerie = crearCola();

/** Cancela todos los avisos de gastos fijos (ej: al cerrar sesión). */
export async function cancelarRecordatoriosFijos() {
  if (Platform.OS === "web") return;
  const todas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    todas
      .filter((n) => n.identifier.startsWith(PREFIJO))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Borra y vuelve a crear los avisos de los fijos con `avisar`. */
export const reprogramarRecordatoriosFijos = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarRecordatoriosFijos();
    const { fijos } = await getBilletera();
    const ahora = Date.now();
    for (const f of fijos) {
      if (!f.avisar) continue;
      const [a, m, d] = proximaFecha(f, hoy()).split("-").map(Number);
      const cuando = new Date(a, m - 1, d - 1, HORA, 0);
      if (cuando.getTime() <= ahora) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIJO}${f.id}`,
        content: {
          title: `Mañana se paga ${f.descripcion}`,
          body: `${pesos(f.monto)} · se registra solo en tus gastos`,
          data: { url: "/gastos" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: cuando,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (e) {
    console.log("Error programando avisos de gastos fijos:", e);
  }
});
