import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { crearCola } from "../utils/cola";
import { hoy } from "../utils/fechas";
import { getListas, TIPOS_LISTA } from "./listas";
import { getMiDia } from "./miDia";
import { CHANNEL_ID, parseHora } from "./notificaciones";

// Avisos de "Mi día" y de "Listas". Cada función borra los suyos (por el
// prefijo del id) y los vuelve a crear desde lo guardado: así se pueden
// llamar las veces que sea (al cambiar algo, al abrir la app, al llegar
// datos de otro dispositivo) sin duplicar avisos.
//
//  - Mi día, ítem diario con aviso  → aviso DAILY   "midia:<id>"
//  - Mi día, ítem de un día con aviso → aviso DATE   "midia:<id>" (si no pasó)
//  - Lista con recordatorio futuro   → aviso DATE    "lista:<id>"

const P_MIDIA = "midia:";
const P_LISTA = "lista:";

const enSerie = crearCola();

async function cancelarConPrefijo(prefijo) {
  const todas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    todas
      .filter((n) => n.identifier.startsWith(prefijo))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

export const reprogramarMiDia = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarConPrefijo(P_MIDIA);
    const datos = await getMiDia();

    for (const item of datos.rutina) {
      if (!item.hora || !item.avisar) continue;
      const { hora24, minutos } = parseHora(item.hora);
      await Notifications.scheduleNotificationAsync({
        identifier: `${P_MIDIA}${item.id}`,
        content: {
          title: "☀️ Mi día",
          body: `Toca: ${item.nombre}`,
          data: { url: "/midia" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: hora24,
          minute: minutos,
          channelId: CHANNEL_ID,
        },
      });
    }

    // Lo de un solo día: hoy o más adelante, y solo si la hora no pasó
    const ahora = Date.now();
    const hoyStr = hoy();
    for (const [fecha, items] of Object.entries(datos.extras)) {
      if (fecha < hoyStr) continue;
      const [a, m, d] = fecha.split("-").map(Number);
      const hechos = new Set(datos.hechos[fecha] ?? []);
      for (const item of items) {
        if (!item.hora || !item.avisar || hechos.has(item.id)) continue;
        const { hora24, minutos } = parseHora(item.hora);
        const cuando = new Date(a, m - 1, d, hora24, minutos);
        if (cuando.getTime() <= ahora) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: `${P_MIDIA}${item.id}`,
          content: {
            title: "☀️ Mi día",
            body: `Toca: ${item.nombre}`,
            data: { url: "/midia" },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: cuando,
            channelId: CHANNEL_ID,
          },
        });
      }
    }
  } catch (e) {
    console.log("Error programando avisos de Mi día:", e);
  }
});

export const reprogramarListas = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarConPrefijo(P_LISTA);
    const ahora = Date.now();
    for (const l of await getListas()) {
      if (!l.recordatorio) continue;
      const cuando = new Date(l.recordatorio);
      if (cuando.getTime() <= ahora) continue;
      const pendientes = l.items.filter((i) => !i.hecho);
      const verbo = TIPOS_LISTA[l.tipo]?.verbo ?? "revisar";
      const muestra = pendientes.slice(0, 4).map((i) => i.texto).join(", ");
      await Notifications.scheduleNotificationAsync({
        identifier: `${P_LISTA}${l.id}`,
        content: {
          title: `${l.tipo === "llevar" ? "🎒" : "🛒"} ${l.nombre}`,
          body: pendientes.length
            ? `No olvides ${verbo}: ${muestra}${pendientes.length > 4 ? "…" : ""}`
            : `Revisa tu lista "${l.nombre}"`,
          data: { url: `/listas?id=${l.id}` },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: cuando,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (e) {
    console.log("Error programando avisos de listas:", e);
  }
});

/** Rehace los avisos de las dos secciones (al abrir la app, al iniciar sesión). */
export async function reprogramarOrganizar() {
  await reprogramarMiDia();
  await reprogramarListas();
}

/** Borra todos los avisos de las dos secciones (al cerrar sesión). */
export async function cancelarOrganizar() {
  if (Platform.OS === "web") return;
  await cancelarConPrefijo(P_MIDIA);
  await cancelarConPrefijo(P_LISTA);
}
