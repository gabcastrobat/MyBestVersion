import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import {
  avisoManana,
  avisoNocheFuturo,
  avisoNocheHoy,
  habitosQueTocan,
} from "../racha/calculo";
import { crearCola } from "../utils/cola";
import { fechaLocal } from "../utils/fechas";
import { CHANNEL_ID } from "./notificaciones";
import { getEstadoRacha } from "./racha";

// Recordatorios para seguir con tus objetivos:
//
// - NOCHE ("racha en peligro"): si a esa hora todavía no sumaste nada hoy,
//   te avisa cuánta racha pierdes a medianoche y qué es lo más rápido que
//   te falta. Si ya sumaste, ese día no suena.
// - MAÑANA ("tus objetivos de hoy"): cuántos hábitos te tocan ese día.
//
// Mismo truco que la bitácora (ver recordatorioBitacora.js): en vez de un
// aviso DAILY, que no se puede saltar un día, se programa un aviso suelto
// por día para los próximos DIAS_ADELANTE días. Se rehacen al abrir la app,
// al marcar algo y cuando llegan datos de otro dispositivo, así que el de
// hoy siempre dice tu racha real.
//
// Los ajustes son de ESTE teléfono (AsyncStorage directo, sin sync): cada
// celular decide si quiere avisos y a qué hora.

const KEY = "racha_recordatorios";
const PREFIJO_NOCHE = "racha:";
const PREFIJO_MANANA = "objetivos:";
// 7 días × 2 avisos = 14. iOS guarda máximo 64 para toda la app.
const DIAS_ADELANTE = 7;

export const AJUSTES_DEFECTO = {
  noche: { activo: true, hora: 20, minuto: 0 },
  manana: { activo: false, hora: 7, minuto: 30 },
};

const enSerie = crearCola();

function limpiarAviso(a, defecto) {
  const hora = Number.isInteger(a?.hora) && a.hora >= 0 && a.hora <= 23 ? a.hora : defecto.hora;
  const minuto =
    Number.isInteger(a?.minuto) && a.minuto >= 0 && a.minuto <= 59 ? a.minuto : defecto.minuto;
  return { activo: a?.activo ?? defecto.activo, hora, minuto };
}

export async function getAjustesRacha() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const guardados = raw ? JSON.parse(raw) : {};
    return {
      noche: limpiarAviso(guardados.noche, AJUSTES_DEFECTO.noche),
      manana: limpiarAviso(guardados.manana, AJUSTES_DEFECTO.manana),
    };
  } catch {
    return AJUSTES_DEFECTO;
  }
}

/** Guarda los ajustes y reprograma. Devuelve los ajustes limpios. */
export async function guardarAjustesRacha(ajustes) {
  const limpios = {
    noche: limpiarAviso(ajustes.noche, AJUSTES_DEFECTO.noche),
    manana: limpiarAviso(ajustes.manana, AJUSTES_DEFECTO.manana),
  };
  await AsyncStorage.setItem(KEY, JSON.stringify(limpios));
  await reprogramarRecordatoriosRacha();
  return limpios;
}

/** Cancela todos los avisos de racha y de objetivos (ej: al cerrar sesión). */
export async function cancelarRecordatoriosRacha() {
  if (Platform.OS === "web") return;
  const todas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    todas
      .filter(
        (n) =>
          n.identifier.startsWith(PREFIJO_NOCHE) ||
          n.identifier.startsWith(PREFIJO_MANANA),
      )
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

async function programar(id, cuando, { titulo, cuerpo }) {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: titulo,
      body: cuerpo,
      // useNotificationObserver abre la pantalla Hoy
      data: { url: "/" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: cuando,
      channelId: CHANNEL_ID,
    },
  });
}

/**
 * Borra los avisos de racha y los vuelve a crear según los ajustes y lo que
 * ya hiciste hoy. Seguro de llamar las veces que sea.
 */
export const reprogramarRecordatoriosRacha = enSerie(async () => {
  if (Platform.OS === "web") return;
  try {
    await cancelarRecordatoriosRacha();
    const ajustes = await getAjustesRacha();
    if (!ajustes.noche.activo && !ajustes.manana.activo) return;

    const estado = await getEstadoRacha();
    if (!estado.conSesion) return;
    const { racha, plan, pendientes } = estado;

    const ahora = Date.now();
    const base = new Date();
    const a = (i, { hora, minuto }) =>
      new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, hora, minuto);

    for (let i = 0; i < DIAS_ADELANTE; i++) {
      if (ajustes.noche.activo) {
        const cuando = a(i, ajustes.noche);
        const esHoy = i === 0;
        // Hoy ya sumaste: hoy no suena. Mañana sí (la racha se vuelve a jugar)
        if (cuando.getTime() > ahora && !(esHoy && racha.hoyHecho)) {
          await programar(
            `${PREFIJO_NOCHE}${fechaLocal(cuando)}`,
            cuando,
            esHoy ? avisoNocheHoy(racha, pendientes) : avisoNocheFuturo(),
          );
        }
      }
      if (ajustes.manana.activo) {
        const cuando = a(i, ajustes.manana);
        if (cuando.getTime() > ahora) {
          const fecha = fechaLocal(cuando);
          // La racha solo se sabe para hoy, o para mañana si hoy ya sumaste
          const rachaEseDia =
            i === 0 ? racha.actual : i === 1 && racha.hoyHecho ? racha.actual : null;
          await programar(
            `${PREFIJO_MANANA}${fecha}`,
            cuando,
            avisoManana(habitosQueTocan(plan, fecha).length, rachaEseDia),
          );
        }
      }
    }
  } catch (e) {
    console.log("Error programando recordatorios de racha:", e);
  }
});
