import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { PREGUNTAS } from "../constants/bitacoras";
import { crearCola } from "../utils/cola";
import { fechaLocal, hoy } from "../utils/fechas";
import { getBitacoras } from "./bitacoras";
import { CHANNEL_ID } from "./notificaciones";

// Recordatorio nocturno para escribir en la bitácora.
//
// ¿Por qué no un trigger DAILY? Porque uno diario no se puede "saltar" un día:
// avisaría aunque ya hayas escrito. En su lugar programamos un aviso suelto
// para cada una de las próximas DIAS_ADELANTE noches y omitimos hoy si ya hay
// entrada. Se reprograma al abrir la app y cada vez que cambian las bitácoras,
// así que la ventana siempre se va corriendo hacia adelante.
//
// Los ajustes se quedan en ESTE dispositivo (AsyncStorage directo, sin sync):
// cada celular decide si quiere el aviso y a qué hora.

const KEY = "bitacoras_recordatorio";
const PREFIJO = "bitacora:";
const DIAS_ADELANTE = 14;

export const AJUSTES_DEFECTO = { activo: false, hora: 21, minuto: 0 };

const enSerie = crearCola();

export async function getAjustesRecordatorio() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...AJUSTES_DEFECTO, ...JSON.parse(raw) } : AJUSTES_DEFECTO;
  } catch {
    return AJUSTES_DEFECTO;
  }
}

export async function guardarAjustesRecordatorio(ajustes) {
  const limpios = {
    activo: !!ajustes.activo,
    hora: ajustes.hora,
    minuto: ajustes.minuto,
  };
  await AsyncStorage.setItem(KEY, JSON.stringify(limpios));
  await reprogramarRecordatorioBitacora();
  return limpios;
}

async function cancelarProgramados() {
  const todas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    todas
      .filter((n) => n.identifier.startsWith(PREFIJO))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

// Una pregunta distinta cada noche (fija por fecha, no al azar, para que
// no cambie cada vez que se reprograma)
function preguntaDe(fecha) {
  const n = fecha.split("-").reduce((acc, x) => acc + Number(x), 0);
  return PREGUNTAS[n % PREGUNTAS.length];
}

/**
 * Borra los avisos de bitácora programados y los vuelve a crear según los
 * ajustes y las entradas guardadas. Seguro de llamar las veces que sea.
 */
export const reprogramarRecordatorioBitacora = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarProgramados();
    const ajustes = await getAjustesRecordatorio();
    if (!ajustes.activo) return;

    const hoyStr = hoy();
    const escribioHoy = (await getBitacoras()).some((b) => b.fecha === hoyStr);
    const ahora = Date.now();
    const base = new Date();

    for (let i = 0; i < DIAS_ADELANTE; i++) {
      const cuando = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate() + i,
        ajustes.hora,
        ajustes.minuto,
      );
      const fecha = fechaLocal(cuando);
      if (cuando.getTime() <= ahora) continue; // ya pasó la hora de hoy
      if (fecha === hoyStr && escribioHoy) continue; // hoy ya escribiste

      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIJO}${fecha}`,
        content: {
          title: "📓 ¿Cómo estuvo tu día?",
          body: `${preguntaDe(fecha)} Dos líneas bastan.`,
          // Lo abre useNotificationObserver: va a Bitácoras con el editor abierto
          data: { url: "/bitacoras?nueva=1" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: cuando,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (e) {
    console.log("Error programando recordatorio de bitácora:", e);
  }
});
