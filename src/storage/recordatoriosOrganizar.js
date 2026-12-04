import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { crearCola } from "../utils/cola";
import { fechaLocal, sumarDias } from "../utils/fechas";
import { avisosTareas } from "../utils/tareasProgramadas";
import { getListas, TIPOS_LISTA } from "./listas";
import { getMiDia, itemsDelDia } from "./miDia";
import { CHANNEL_ID, parseHora } from "./notificaciones";
import { getTareas } from "./tareas";

// Avisos de "Mi día", de "Listas" y de tareas programadas. Cada función borra los suyos (por el
// prefijo del id) y los vuelve a crear desde lo guardado: así se pueden
// llamar las veces que sea (al cambiar algo, al abrir la app, al llegar
// datos de otro dispositivo) sin duplicar avisos.
//
//  - Mi día → un aviso DATE por ítem y por día, "midia:<id>:<fecha>", para
//    los próximos DIAS_MIDIA días. ¿Por qué no un DAILY? Porque uno diario no
//    se puede saltar un día: sonaría aunque ya lo hubieras marcado. Así, el
//    día en que está hecho simplemente no se programa (y desmarcarlo antes
//    de la hora lo vuelve a programar). La ventana se corre hacia adelante
//    cada vez que se abre la app.
//  - Lista con recordatorio futuro → aviso DATE "lista:<id>"
//  - Tarea programada con aviso → aviso DATE "tarea:<id>" (las más cercanas,
//    ver MAX_AVISOS_TAREAS en utils/tareasProgramadas.js)

const P_MIDIA = "midia:";
const P_LISTA = "lista:";
const P_TAREA = "tarea:";

const EMOJI_PRIORIDAD = { Alta: "🔴", Media: "🟡", Baja: "🟢" };

const enSerie = crearCola();

async function cancelarConPrefijo(prefijo) {
  const todas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    todas
      .filter((n) => n.identifier.startsWith(prefijo))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

// Días hacia adelante con avisos de Mi día. Si no abres la app en este
// tiempo, los avisos se acaban hasta que la vuelvas a abrir.
const DIAS_MIDIA = 7;

/**
 * Los avisos de Mi día que tocan desde `desde` (Date): uno por ítem con
 * hora y aviso, por día, salvo los ya marcados y los que ya pasaron.
 * Función pura (se prueba sin notificaciones).
 * @returns {{ id: string, nombre: string, cuando: Date }[]}
 */
export function avisosMiDia(datos, desde = new Date()) {
  const avisos = [];
  const base = fechaLocal(desde);
  for (let i = 0; i < DIAS_MIDIA; i++) {
    const fecha = sumarDias(base, i);
    const [a, m, d] = fecha.split("-").map(Number);
    for (const item of itemsDelDia(datos, fecha)) {
      if (!item.hora || !item.avisar || item.hecho) continue;
      const { hora24, minutos } = parseHora(item.hora);
      const cuando = new Date(a, m - 1, d, hora24, minutos);
      if (cuando <= desde) continue;
      avisos.push({ id: `${P_MIDIA}${item.id}:${fecha}`, nombre: item.nombre, cuando });
    }
  }
  return avisos;
}

export const reprogramarMiDia = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarConPrefijo(P_MIDIA);
    for (const a of avisosMiDia(await getMiDia())) {
      await Notifications.scheduleNotificationAsync({
        identifier: a.id,
        content: {
          title: "☀️ Mi día",
          body: `Toca: ${a.nombre}`,
          data: { url: "/midia" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: a.cuando,
          channelId: CHANNEL_ID,
        },
      });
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

export const reprogramarTareas = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarConPrefijo(P_TAREA);
    for (const { id, tarea, cuando } of avisosTareas(await getTareas())) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${P_TAREA}${id}`,
        content: {
          title: "📌 Tarea pendiente",
          body: `${EMOJI_PRIORIDAD[tarea.prioridad] ?? ""} ${tarea.nombre}`.trim(),
          data: { url: "/tareas" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: cuando,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (e) {
    console.log("Error programando avisos de tareas:", e);
  }
});

/** Rehace los avisos de las tres secciones (al abrir la app, al iniciar sesión). */
export async function reprogramarOrganizar() {
  await reprogramarMiDia();
  await reprogramarListas();
  await reprogramarTareas();
}

/** Borra todos los avisos de las tres secciones (al cerrar sesión). */
export async function cancelarOrganizar() {
  if (Platform.OS === "web") return;
  await cancelarConPrefijo(P_MIDIA);
  await cancelarConPrefijo(P_LISTA);
  await cancelarConPrefijo(P_TAREA);
}
