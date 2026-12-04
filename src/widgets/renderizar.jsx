import { bloqueoActivo } from "../storage/bloqueo";
import { getEstadoRacha } from "../storage/racha";
import { WidgetHoy, WidgetRacha } from "./disenos";
import { WIDGETS } from "./nombres";

// Arma el widget que toca con los datos actuales. Nunca lanza: si algo
// falla, dibuja el widget vacío en vez de dejar el launcher con un error.

/**
 * @param {string} nombre  WIDGETS.racha | WIDGETS.hoy
 * @param {{ height?: number }} info  WidgetInfo de react-native-android-widget
 */
export async function renderizarWidget(nombre, info = {}) {
  let estado;
  let privado = false;
  try {
    [estado, privado] = await Promise.all([getEstadoRacha(), bloqueoActivo()]);
  } catch (e) {
    console.log("Error leyendo datos del widget:", e);
    estado = {
      conSesion: true,
      racha: { actual: 0, mejor: 0, hoyHecho: false, enPeligro: false },
      semana: [],
      hechos: 0,
      total: 0,
      pendientes: [],
    };
  }
  if (nombre === WIDGETS.hoy) {
    return <WidgetHoy estado={estado} privado={privado} alto={info.height ?? 110} />;
  }
  return <WidgetRacha estado={estado} />;
}

/**
 * Lo llama Android (sin abrir la app) cuando el widget se agrega, cuando
 * toca su actualización periódica (cada 30 min) o cuando cambia de tamaño.
 * Se registra en index.js.
 */
export async function tareaWidgets({ widgetInfo, widgetAction, renderWidget }) {
  switch (widgetAction) {
    case "WIDGET_ADDED":
    case "WIDGET_UPDATE":
    case "WIDGET_RESIZED":
      renderWidget(await renderizarWidget(widgetInfo.widgetName, widgetInfo));
      break;
    default:
      // WIDGET_DELETED: no hay nada que limpiar. Los toques abren la app
      // (OPEN_APP / OPEN_URI) y no pasan por aquí.
      break;
  }
}
