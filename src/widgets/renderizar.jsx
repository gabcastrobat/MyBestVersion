import { bloqueoActivo } from "../storage/bloqueo";
import { getEstadoRacha } from "../storage/racha";
import { WidgetHoy, WidgetRacha } from "./disenos";
import { ACCION_MARCAR, WIDGETS } from "./nombres";

// Arma el widget que toca con los datos actuales. Nunca lanza: si algo
// falla, dibuja el widget vacío en vez de dejar el launcher con un error.

/**
 * @param {string} nombre  WIDGETS.racha | WIDGETS.hoy
 * @param {{ height?: number }} info  WidgetInfo de react-native-android-widget
 * @param {{ marcando?: string }} opciones  id que se acaba de tocar (se ve hecho ya)
 */
export async function renderizarWidget(nombre, info = {}, { marcando = null } = {}) {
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
      pendientesItems: [],
    };
  }
  if (nombre === WIDGETS.hoy) {
    return (
      <WidgetHoy
        estado={estado}
        privado={privado}
        alto={info.height ?? 110}
        marcando={marcando}
      />
    );
  }
  return <WidgetRacha estado={estado} />;
}

/**
 * Lo llama Android (sin abrir la app) cuando el widget se agrega, cuando
 * toca su actualización periódica (cada 30 min), cuando cambia de tamaño y
 * cuando tocas un pendiente para marcarlo. Se registra en index.js.
 */
export async function tareaWidgets({
  widgetInfo,
  widgetAction,
  clickAction,
  clickActionData,
  renderWidget,
}) {
  const nombre = widgetInfo.widgetName;
  switch (widgetAction) {
    case "WIDGET_ADDED":
    case "WIDGET_UPDATE":
    case "WIDGET_RESIZED":
      renderWidget(await renderizarWidget(nombre, widgetInfo));
      break;
    case "WIDGET_CLICK":
      if (clickAction === ACCION_MARCAR) await marcar(widgetInfo, clickActionData, renderWidget);
      break;
    default:
      // WIDGET_DELETED: no hay nada que limpiar. OPEN_APP / OPEN_URI los
      // resuelve Android solo y no pasan por aquí.
      break;
  }
}

async function marcar(widgetInfo, item, renderWidget) {
  const nombre = widgetInfo.widgetName;
  // 1. Al instante: la fila tocada se ve hecha (guardar tarda un poco)
  renderWidget(await renderizarWidget(nombre, widgetInfo, { marcando: item?.id }));
  // Se importa aquí: solo hace falta al tocar, no en cada actualización
  const { marcarDesdeWidget, subirSiAppCerrada } = require("./acciones");
  let cambio = false;
  try {
    cambio = await marcarDesdeWidget(item);
  } catch (e) {
    console.log("Widget: no se pudo marcar:", e);
  }
  // 2. Con los datos reales: sale de la lista y suben el avance y la racha
  renderWidget(await renderizarWidget(nombre, widgetInfo));
  // 3. Los demás widgets (ej: el de Racha) también cambian
  const { actualizarWidgets } = require("./actualizar");
  await actualizarWidgets();
  // 4. Al final, a la nube (puede tardar; el widget ya quedó al día)
  if (cambio) await subirSiAppCerrada();
}
