import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { getResumenPorFecha } from "../storage/actividades";
import { useVersionDatos } from "../sync/sesion";

// Devuelve { "YYYY-MM-DD": { rutina: n, tarea: n } } para marcar los días
// del calendario. Recarga al ganar foco, como el resto de hooks.
export function useResumenCalendario() {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [resumen, setResumen] = useState({});

  useFocusEffect(
    useCallback(() => {
      // Liga esta recarga a `versionDatos`: se repite cuando llegan datos de la nube
      if (versionDatos < 0) return;
      let activo = true;
      getResumenPorFecha().then((data) => {
        if (activo) setResumen(data);
      });
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  return { resumen };
}
