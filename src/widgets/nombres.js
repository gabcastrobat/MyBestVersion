// Nombres de los widgets. Tienen que ser IGUALES a los de app.json
// (plugin "react-native-android-widget" → widgets[].name): con ese nombre
// se genera la clase nativa de cada uno.
export const WIDGETS = {
  racha: "RachaWidget",
  hoy: "HoyWidget",
};

// clickAction de los pendientes del widget Hoy: tocarlo lo marca sin abrir
// la app (lo maneja renderizar.jsx → acciones.js)
export const ACCION_MARCAR = "MARCAR";
