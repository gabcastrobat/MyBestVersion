import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import * as storage from "../storage/comida";
import { useVersionDatos } from "../sync/sesion";

// Todo lo de la pantalla Comida para un día: registros, metas, agua, ayuno y
// peso. Recarga al ganar foco, al cambiar de día y al llegar datos de la nube.
export function useComida(fecha) {
  const versionDatos = useVersionDatos();
  const [datos, setDatos] = useState(null);

  const cargar = useCallback(async () => {
    const [registros, ajustes, agua, ayuno, pesos, recientes] = await Promise.all([
      storage.getRegistrosDelDia(fecha),
      storage.getAjustesComida(),
      storage.getAgua(fecha),
      storage.getAyuno(),
      storage.getPesos(),
      storage.getRecientes(),
    ]);
    setDatos({ registros, ajustes, agua, ayuno, pesos, recientes });
  }, [fecha]);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      cargar().catch((e) => console.log("Error cargando comida:", e));
    }, [cargar, versionDatos]),
  );

  // Cada acción guarda y vuelve a leer: los totales salen siempre del almacenamiento
  const tras = (accion) => async (...args) => {
    const r = await accion(...args);
    await cargar();
    return r;
  };

  return {
    ...(datos ?? {}),
    cargando: datos === null,
    totales: storage.totalesDelDia(datos?.registros ?? []),
    agregar: tras((registro) => storage.agregarRegistro(registro, fecha)),
    actualizar: tras((id, cambios) => storage.actualizarRegistro(fecha, id, cambios)),
    eliminar: tras((id) => storage.eliminarRegistro(fecha, id)),
    sumarAgua: tras((ml) => storage.sumarAgua(ml, fecha)),
    guardarAjustes: tras(storage.guardarAjustesComida),
    empezarAyuno: tras(storage.empezarAyuno),
    terminarAyuno: tras(storage.terminarAyuno),
    cancelarAyuno: tras(storage.cancelarAyuno),
    anotarPeso: tras(storage.anotarPeso),
  };
}
