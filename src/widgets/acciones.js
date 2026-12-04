import AsyncStorage from "@react-native-async-storage/async-storage";
import { getPlan, marcarHabitoHoy } from "../storage/plan";
import { reprogramarRecordatoriosRacha } from "../storage/recordatoriosRacha";
import { getTareas, toggleTarea } from "../storage/tareas";
import { avisarCambioExterno } from "../sync/cambiosExternos";
import { configurarSync, sincronizar, syncActivo } from "../sync/motor";
import { leerToken } from "../sync/token";
import { hoy } from "../utils/fechas";

// Lo que pasa al tocar un pendiente en el widget Hoy, sin abrir la app.
//
// Usa las MISMAS funciones que la app (marcarHabitoHoy, toggleTarea): se
// guarda, va al historial, da XP y oro (con bono por racha) y le pega al
// jefe, exactamente igual que marcarlo adentro.
//
// Android corre esto en segundo plano con un límite de 30 s. Puede pasar
// con la app abierta (mismo proceso: la pantalla se entera y la sync sube
// sola) o con la app cerrada (proceso nuevo: aquí se sube a mano).

// Lo que se espera a la nube antes de soltar la tarea. Si no alcanza, el
// cambio queda pendiente y sube la próxima vez que abras la app.
const ESPERA_SUBIDA_MS = 15000;

/**
 * Marca un hábito (completo) o completa una tarea de HOY.
 * Solo marca: si ya estaba hecho (el widget mostraba algo viejo), no lo
 * desmarca. Devuelve true si cambió algo. No sube a la nube: eso es
 * subirSiAppCerrada(), después de redibujar (así el widget no espera).
 * @param {{ tipo: "habito" | "tarea", id: string }} item
 */
export async function marcarDesdeWidget({ tipo, id } = {}) {
  if (!id || !(await AsyncStorage.getItem("sesion_usuario"))) return false;

  let cambio = false;
  if (tipo === "habito") {
    const habito = (await getPlan()).habitos.find((h) => h.id === id);
    if (habito && habito.estado === "activo" && !habito.dias[hoy()]) {
      await marcarHabitoHoy(id, "completo");
      cambio = true;
    }
  } else if (tipo === "tarea") {
    const tarea = (await getTareas()).find((t) => t.id === id);
    if (tarea && !tarea.completada) {
      await toggleTarea(id);
      cambio = true;
    }
  }
  if (!cambio) return false;

  // El aviso de "racha en peligro" de esta noche ya no hace falta
  await reprogramarRecordatoriosRacha();
  // Si la app está abierta en segundo plano, que sus pantallas vuelvan a leer
  avisarCambioExterno();
  return true;
}

// Con la app abierta la sync ya está configurada y sube sola a los 2 s.
// Con la app cerrada nadie la configuró: se arma con la sesión guardada y se
// intenta subir ya, para que tus otros dispositivos lo vean. Si no hay
// internet no pasa nada: queda pendiente y no se pierde.
export async function subirSiAppCerrada() {
  if (syncActivo()) return;
  try {
    const [token, raw] = await Promise.all([
      leerToken(),
      AsyncStorage.getItem("sesion_usuario"),
    ]);
    if (!token || !raw) return;
    configurarSync({ token, usuarioId: JSON.parse(raw).id });
    await Promise.race([
      sincronizar(),
      new Promise((listo) => setTimeout(listo, ESPERA_SUBIDA_MS)),
    ]);
  } catch (e) {
    console.log("Widget: no se pudo subir el cambio:", e);
  }
}
