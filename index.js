// Punto de entrada de la app. Antes era "expo-router/entry" directo en
// package.json; ahora pasa por aquí para registrar también los widgets.
import "expo-router/entry";
import { Platform } from "react-native";

// Widgets de Android: Android los actualiza en segundo plano (sin abrir la
// app) y llama a esta tarea para saber qué dibujar. Va con require y try
// porque en un APK sin el módulo nativo la librería lanza al cargarse.
if (Platform.OS === "android") {
  try {
    const { registerWidgetTaskHandler } = require("react-native-android-widget");
    const { tareaWidgets } = require("./src/widgets/renderizar");
    registerWidgetTaskHandler(tareaWidgets);
  } catch {
    // APK viejo sin widgets: la app funciona igual
  }
}
