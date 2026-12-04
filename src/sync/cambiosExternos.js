// Aviso de "los datos cambiaron fuera de las pantallas" (ej: marcaste un
// hábito desde el widget mientras la app seguía abierta en segundo plano).
//
// SesionProvider escucha y sube `versionDatos`: todos los hooks vuelven a
// leer, igual que cuando llegan datos de otro dispositivo. Si la app está
// cerrada no hay nadie escuchando y no pasa nada: al abrirla ya lee lo nuevo.

const oyentes = new Set();

/** @returns {() => void} para dejar de escuchar */
export function escucharCambiosExternos(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

export function avisarCambioExterno() {
  for (const fn of oyentes) {
    try {
      fn();
    } catch (e) {
      console.log("Error avisando un cambio externo:", e);
    }
  }
}
