import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { getActividadesPorFecha } from "../storage/actividades";
import { useVersionDatos } from "../sync/sesion";

// Hook del historial: devuelve lo que se completó en una fecha ("YYYY-MM-DD").
// Mismo patrón que useTareas: recarga cada vez que la pestaña
// gana foco, así ves al instante lo que marcaste en otra pestaña.
export function useActividades(fecha) {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [actividades, setActividades] = useState([]);
  const [cargando, setCargando] = useState(true);

  useFocusEffect(
    useCallback(() => {
      // Liga esta recarga a `versionDatos`: se repite cuando llegan datos de la nube
      if (versionDatos < 0) return;
      let activo = true;
      getActividadesPorFecha(fecha).then((data) => {
        if (activo) {
          // Más recientes primero
          data.sort((a, b) => b.completadaEn.localeCompare(a.completadaEn));
          setActividades(data);
          setCargando(false);
        }
      });
      return () => {
        activo = false;
      };
    }, [fecha, versionDatos]), // si cambia la fecha, se vuelve a cargar
  );

  return { actividades, cargando };
}
