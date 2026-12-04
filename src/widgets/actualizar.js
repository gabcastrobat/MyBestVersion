import { Platform } from "react-native";
import { WIDGETS } from "./nombres";

// Puente con react-native-android-widget, solo en Android.
//
// La librería es nativa: si el APK instalado todavía no la trae (hay que
// recompilar), importarla lanza. Por eso se carga con require dentro de un
// try (igual que la huella en storage/bloqueo.js): sin el módulo, los
// widgets simplemente no existen y el resto de la app sigue normal.

let modulo; // undefined = no se ha intentado; null = no está

function lib() {
  if (Platform.OS !== "android") return null;
  if (modulo === undefined) {
    try {
      modulo = require("react-native-android-widget");
    } catch {
      modulo = null;
    }
  }
  return modulo;
}

/** ¿Este build trae los widgets? (Android con el APK nuevo) */
export function widgetsDisponibles() {
  return !!lib();
}

/**
 * Vuelve a dibujar todos los widgets que estén en la pantalla de inicio.
 * Si no hay ninguno puesto, no hace nada. Seguro de llamar las veces que sea.
 */
export async function actualizarWidgets() {
  const L = lib();
  if (!L) return;
  try {
    const { renderizarWidget } = require("./renderizar");
    for (const nombre of Object.values(WIDGETS)) {
      await L.requestWidgetUpdate({
        widgetName: nombre,
        renderWidget: (info) => renderizarWidget(nombre, info),
      });
    }
  } catch (e) {
    console.log("Error actualizando widgets:", e);
  }
}

/**
 * Abre el aviso del launcher para poner el widget en la pantalla de inicio.
 * Devuelve false si el launcher no lo permite (entonces hay que agregarlo a
 * mano: mantener presionado el fondo → Widgets → MyBestVersion).
 */
export async function pedirWidget(nombre) {
  const L = lib();
  if (!L) return false;
  try {
    return await L.requestPinWidget({ widgetName: nombre });
  } catch {
    return false;
  }
}
