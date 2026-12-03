// Enfoque (Pomodoro): bloques de trabajo con descansos.
//
// - El bloque en curso se guarda como "hora de fin", no como un contador:
//   si cierras la app o se apaga la pantalla, al volver el tiempo sigue bien.
//   Vive solo en este teléfono (enfoque_en_curso).
// - Al empezar se programa una notificación local para el final; tocarla
//   abre esta pantalla.
// - Las sesiones de enfoque terminadas viajan entre dispositivos
//   (enfoque_sesiones), cuentan en el calendario y dan XP (con tope diario).

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import almacen from "../sync/almacen";
import { crearCola } from "../utils/cola";
import { fechaLocal } from "../utils/fechas";
import { registrarActividad } from "./actividades";
import { premiar } from "./personaje";

const enSerie = crearCola();

const K_CURSO = "enfoque_en_curso";
const K_SESIONES = "enfoque_sesiones";
const ID_NOTIF = "enfoque-fin";

export const FASES = {
  enfoque: { titulo: "Enfoque", minutos: 25, icono: "flame-outline" },
  corto: { titulo: "Descanso corto", minutos: 5, icono: "cafe-outline" },
  largo: { titulo: "Descanso largo", minutos: 15, icono: "leaf-outline" },
};
export const DURACIONES_ENFOQUE = [15, 25, 45, 60];

function notificaciones() {
  if (Platform.OS === "web") return null;
  try {
    return require("expo-notifications");
  } catch {
    return null;
  }
}

async function avisarAlFinal(segundos, fase, etiqueta) {
  const N = notificaciones();
  if (!N || segundos < 1) return;
  try {
    await N.cancelScheduledNotificationAsync(ID_NOTIF).catch(() => {});
    await N.scheduleNotificationAsync({
      identifier: ID_NOTIF,
      content: {
        title: fase === "enfoque" ? "¡Bloque de enfoque terminado!" : "Se acabó el descanso",
        body:
          fase === "enfoque"
            ? `${etiqueta ? `${etiqueta}: ` : ""}tómate un respiro.`
            : "¿Otro bloque? Tú puedes.",
        data: { url: "/enfoque" },
      },
      trigger: {
        type: N.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.round(segundos),
        channelId: "recordatorios",
      },
    });
  } catch (e) {
    console.log("No se pudo programar el aviso de enfoque:", e);
  }
}

async function cancelarAviso() {
  const N = notificaciones();
  if (!N) return;
  await N.cancelScheduledNotificationAsync(ID_NOTIF).catch(() => {});
}

/**
 * Bloque en curso o null:
 * { fase, etiqueta, tareaId, duracionSeg, finEn (ISO) | null, restanteSeg | null }
 * finEn null = en pausa (restanteSeg dice cuánto le quedaba).
 */
export async function getEnCurso() {
  const raw = await AsyncStorage.getItem(K_CURSO);
  return raw ? JSON.parse(raw) : null;
}

/** Segundos que le quedan al bloque (0 si ya terminó). */
export function restante(enCurso, ahora = Date.now()) {
  if (!enCurso) return 0;
  if (!enCurso.finEn) return enCurso.restanteSeg ?? 0;
  return Math.max(0, Math.ceil((new Date(enCurso.finEn).getTime() - ahora) / 1000));
}

export const iniciar = enSerie(async ({ fase, minutos, etiqueta = null, tareaId = null }) => {
  const duracionSeg = Math.round(minutos * 60);
  const enCurso = {
    fase,
    etiqueta,
    tareaId,
    duracionSeg,
    inicio: new Date().toISOString(),
    finEn: new Date(Date.now() + duracionSeg * 1000).toISOString(),
    restanteSeg: null,
  };
  await AsyncStorage.setItem(K_CURSO, JSON.stringify(enCurso));
  await avisarAlFinal(duracionSeg, fase, etiqueta);
  return enCurso;
});

export const pausar = enSerie(async () => {
  const e = await getEnCurso();
  if (!e?.finEn) return e;
  const pausado = { ...e, finEn: null, restanteSeg: restante(e) };
  await AsyncStorage.setItem(K_CURSO, JSON.stringify(pausado));
  await cancelarAviso();
  return pausado;
});

export const reanudar = enSerie(async () => {
  const e = await getEnCurso();
  if (!e || e.finEn) return e;
  const seg = e.restanteSeg ?? 0;
  const sigue = {
    ...e,
    finEn: new Date(Date.now() + seg * 1000).toISOString(),
    restanteSeg: null,
  };
  await AsyncStorage.setItem(K_CURSO, JSON.stringify(sigue));
  await avisarAlFinal(seg, e.fase, e.etiqueta);
  return sigue;
});

/** Abandona el bloque sin premio. */
export const cancelar = enSerie(async () => {
  await AsyncStorage.removeItem(K_CURSO);
  await cancelarAviso();
});

export async function getSesiones() {
  const raw = await almacen.getItem(K_SESIONES);
  return raw ? JSON.parse(raw) : [];
}

/**
 * Si el bloque en curso ya terminó, lo cierra: guarda la sesión (si era de
 * enfoque), la anota en el calendario y da la XP. Devuelve
 * { fase, sesion } o null si no había nada que cerrar. Es seguro llamarla
 * varias veces: solo la primera cierra.
 */
export const completarSiTermino = enSerie(async () => {
  const e = await getEnCurso();
  if (!e || restante(e) > 0) return null;
  await AsyncStorage.removeItem(K_CURSO);
  if (e.fase !== "enfoque") return { fase: e.fase, sesion: null };

  const fin = e.finEn ? new Date(e.finEn) : new Date();
  const sesion = {
    id: `${fin.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    fecha: fechaLocal(fin),
    terminadaEn: fin.toISOString(),
    minutos: Math.round(e.duracionSeg / 60),
    etiqueta: e.etiqueta,
    tareaId: e.tareaId,
  };
  const sesiones = await getSesiones();
  // Se guardan las últimas 500 (suficiente para estadísticas, sin crecer sin fin)
  await almacen.setItem(K_SESIONES, JSON.stringify([...sesiones, sesion].slice(-500)));
  await registrarActividad("enfoque", {
    id: sesion.id,
    nombre: sesion.etiqueta || `Enfoque de ${sesion.minutos} min`,
    categoria: "Enfoque",
  });
  await premiar(`enfoque:${sesion.id}:${sesion.fecha}`, {
    tipo: "enfoque",
    texto: `Enfoque: ${sesion.minutos} min${sesion.etiqueta ? ` · ${sesion.etiqueta}` : ""}`,
    contador: "enfoques",
  });
  return { fase: e.fase, sesion };
});
