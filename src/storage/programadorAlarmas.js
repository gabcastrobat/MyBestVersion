import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  RepeatFrequency,
  TriggerType,
} from "react-native-notify-kit";
import { Platform } from "react-native";
import {
  DESAFIOS,
  getAlarmas,
  proximaEnDia,
  proximaUnaVez,
  SONIDOS,
  sonidoDe,
  textoHora,
} from "./alarmas";

// Conecta las alarmas guardadas con el AlarmManager de Android.
//
// Idea clave: en vez de ir sumando y restando alarmas sueltas (fácil que
// queden "fantasmas"), cada vez que algo cambia BORRAMOS todas las que
// programamos y las volvemos a crear desde el storage. El storage es la
// única fuente de verdad; Android solo tiene una copia.

// En Android 8+ el sonido es del CANAL, no de cada notificación, y un canal
// ya creado no se puede modificar. Por eso hay un canal por sonido.
// "sistema" conserva el id del canal original (las alarmas que ya existían
// siguen igual). Si cambias algo de un canal (vibración, el audio de un
// sonido) hay que subir su versión en el id, porque Android no lo actualiza.
const CANAL_SISTEMA = "alarmas-v1";
const PREFIJO = "alarma:";

const esAndroid = Platform.OS === "android";

function canalDe(sonido) {
  return sonido === "sistema" ? CANAL_SISTEMA : `alarmas-${sonido}-v1`;
}

function datosCanal(id, sonido) {
  const s = SONIDOS[sonido];
  return {
    id,
    name: sonido === "sistema" ? "Alarmas" : `Alarmas · ${s.label}`,
    description: "Alarmas que se apagan con un desafío físico",
    importance: AndroidImportance.HIGH,
    // Nombre del archivo en res/raw (sin extensión) o el tono del celular
    sound: s.recurso ?? "default",
    vibration: true,
    vibrationPattern: [500, 500, 500, 500],
    bypassDnd: true, // sonar aunque esté en "No molestar" (si el usuario lo permite)
  };
}

// ¿Este APK trae el archivo del sonido en res/raw? Los sonidos llegan con
// un build nativo; si esta versión del JS llegó por OTA a un APK viejo, no
// están. Si en ese caso creáramos el canal, Android le pondría el tono por
// defecto y ese canal quedaría así PARA SIEMPRE (aun con el APK nuevo).
// Se prueba con un canal temporal de id único (si se reusara el id, Android
// "resucitaría" el canal borrado con sus ajustes viejos) y se borra.
async function sonidoInstalado(recurso) {
  const id = `alarmas-comprobar-${Date.now()}`;
  await notifee.createChannel({ id, name: "Comprobando sonido", sound: recurso, importance: AndroidImportance.MIN });
  try {
    // Si el archivo existe, Android guarda android.resource://…/raw/<recurso>
    // y la librería devuelve `sound` con ese nombre; si no, queda el del sistema.
    const canal = await notifee.getChannel(id);
    return canal?.sound === recurso;
  } finally {
    await notifee.deleteChannel(id);
  }
}

// Canal listo para usar con `sonido`: crea el suyo si el APK trae el
// archivo; si no, el de "Del celular" (que suene con otro tono, nunca mudo).
// Se recuerda durante la sesión: el APK no cambia sin reiniciar la app.
const canalesListos = new Map();

async function prepararCanal(sonido) {
  if (canalesListos.has(sonido)) return canalesListos.get(sonido);
  const { recurso } = SONIDOS[sonido];
  let id = CANAL_SISTEMA;
  if (recurso) {
    // Si ya existe, lo creamos nosotros tras comprobar el archivo: se usa tal
    // cual (y si el usuario le cambió el tono en Ajustes, se respeta).
    const existe = Boolean(await notifee.getChannel(canalDe(sonido)));
    if (existe || (await sonidoInstalado(recurso))) id = canalDe(sonido);
  }
  await notifee.createChannel(datosCanal(id, id === CANAL_SISTEMA ? "sistema" : sonido));
  canalesListos.set(sonido, id);
  return id;
}

function construirNotificacion(alarma, idNotificacion, canal) {
  const d = DESAFIOS[alarma.desafio];
  const que = d.unidad === "seg" ? `${alarma.cantidad} s de ${d.label.toLowerCase()}` : `${alarma.cantidad} ${d.label.toLowerCase()}`;
  return {
    id: idNotificacion,
    title: `⏰ ${textoHora(alarma.hora, alarma.minuto)}${alarma.etiqueta ? ` · ${alarma.etiqueta}` : ""}`,
    body: `${d.icono} Haz ${que} para apagarla`,
    // Lo que leerá la pantalla del desafío para saber qué alarma sonó
    data: { tipo: "alarma", alarmaId: alarma.id },
    android: {
      channelId: canal,
      // Solo cuenta en Android 7 (en 8+ manda el canal)
      sound: canal === CANAL_SISTEMA ? "default" : SONIDOS[sonidoDe(alarma)].recurso,
      category: AndroidCategory.ALARM,
      importance: AndroidImportance.HIGH,
      // Abre la app a pantalla completa aunque el celular esté bloqueado
      fullScreenAction: { id: "default" },
      pressAction: { id: "default" },
      // PASO ACTUAL: todavía no existe la pantalla del desafío, así que la
      // notificación se puede deslizar y el sonido suena una vez.
      // En el paso siguiente pasan a ongoing: true (no se puede quitar) y
      // el sonido en bucle lo pone expo-audio hasta completar el ejercicio.
      ongoing: false,
      autoCancel: true,
      lightUpScreen: true,
    },
  };
}

function construirTrigger(timestamp, repetirSemanal) {
  return {
    type: TriggerType.TIMESTAMP,
    timestamp,
    repeatFrequency: repetirSemanal ? RepeatFrequency.WEEKLY : RepeatFrequency.NONE,
    // SET_ALARM_CLOCK es el modo que usan las apps de reloj: Android lo trata
    // como alarma "de verdad" (sale el icono ⏰ arriba y no lo retrasa
    // el ahorro de batería). Es el más fiable en Xiaomi/HyperOS.
    alarmManager: { type: AlarmType.SET_ALARM_CLOCK },
  };
}

// Borra todas nuestras alarmas programadas y las vuelve a crear.
export async function reprogramarAlarmas() {
  if (!esAndroid) return;

  const ids = await notifee.getTriggerNotificationIds();
  // (la de prueba no se toca: es temporal y se borra sola al sonar)
  const nuestras = ids.filter((id) => id.startsWith(PREFIJO) && id !== `${PREFIJO}prueba`);
  if (nuestras.length) await notifee.cancelTriggerNotifications(nuestras);

  const ahora = new Date();
  const alarmas = (await getAlarmas()).filter((a) => a.activa);
  // Solo se crean los canales que se usan, para no llenar los ajustes de
  // notificaciones del celular con 7 canales de alarmas
  const canales = {};
  for (const sonido of new Set(alarmas.map(sonidoDe))) canales[sonido] = await prepararCanal(sonido);

  for (const alarma of alarmas) {
    if (alarma.dias.length === 0) {
      // Una sola vez: un único disparo, sin repetición
      const fecha = proximaUnaVez(alarma, ahora);
      await notifee.createTriggerNotification(
        construirNotificacion(alarma, `${PREFIJO}${alarma.id}:una`, canales[sonidoDe(alarma)]),
        construirTrigger(fecha.getTime(), false),
      );
    } else {
      // Un disparo por cada día elegido, que se repite cada semana
      for (const dia of alarma.dias) {
        const fecha = proximaEnDia(alarma, dia, ahora);
        await notifee.createTriggerNotification(
          construirNotificacion(alarma, `${PREFIJO}${alarma.id}:${dia}`, canales[sonidoDe(alarma)]),
          construirTrigger(fecha.getTime(), true),
        );
      }
    }
  }
}

// Programa un disparo de prueba dentro de `segundos` (para comprobar que
// suena con la pantalla bloqueada sin esperar a la hora real).
// Devuelve { conSonidoElegido: false } si el APK no trae el sonido y va a
// sonar con el del celular, para avisarlo en pantalla.
export async function probarAlarma(alarma, segundos = 10) {
  if (!esAndroid) return { conSonidoElegido: true };
  const sonido = sonidoDe(alarma);
  const canal = await prepararCanal(sonido);
  await notifee.createTriggerNotification(
    construirNotificacion(alarma, `${PREFIJO}prueba`, canal),
    construirTrigger(Date.now() + segundos * 1000, false),
  );
  return { conSonidoElegido: sonido === "sistema" || canal !== CANAL_SISTEMA };
}

// ───────────────────────── Permisos ─────────────────────────
// En Android moderno una alarma puede fallar en silencio por 3 motivos.
// Los revisamos para avisar en la pantalla en vez de descubrirlo a las 6 AM.

export async function estadoPermisosAlarma() {
  if (!esAndroid) return { exactas: true, pantallaCompleta: true, bateria: true };
  const ajustes = await notifee.getNotificationSettings();
  const pantalla = ajustes.android.fullScreenIntent;
  const ahorroActivo = await notifee.isBatteryOptimizationEnabled();
  return {
    // Permiso de "alarmas y recordatorios" (Android 12+)
    exactas: ajustes.android.alarm !== AndroidNotificationSetting.DISABLED,
    // Permiso de notificaciones a pantalla completa (Android 14+)
    pantallaCompleta: pantalla !== AndroidNotificationSetting.DISABLED,
    // Que el ahorro de batería no "duerma" la app
    bateria: !ahorroActivo,
  };
}

export async function abrirAjuste(tipo) {
  if (tipo === "exactas") return notifee.openAlarmPermissionSettings();
  // El interruptor de pantalla completa vive en los ajustes de
  // notificaciones de la app
  if (tipo === "pantallaCompleta") return notifee.openNotificationSettings();
  if (tipo === "bateria") return notifee.openBatteryOptimizationSettings();
}
