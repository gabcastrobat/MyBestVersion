import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useVersionDatos } from "../sync/sesion";

/**
 * Patrón común de los hooks de datos: lee al ganar foco, vuelve a leer cuando
 * llegan datos de otro dispositivo y, si la lectura falla, NO se queda
 * cargando para siempre: expone el error y una forma de reintentar.
 *
 * @param {() => Promise<any>} leer  función que trae los datos
 * @param {any} inicial              valor mientras carga
 * @returns {{ datos, setDatos, cargando, error, reintentar }}
 */
export function useCargaEnFoco(leer, inicial) {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [datos, setDatos] = useState(inicial);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  // Cambiarlo fuerza una lectura nueva (botón "Reintentar")
  const [intento, setIntento] = useState(0);

  useFocusEffect(
    useCallback(() => {
      // Liga esta recarga a `versionDatos`: se repite cuando llegan datos de la nube
      if (versionDatos < 0) return;
      let activo = true;
      leer()
        .then((data) => {
          if (!activo) return;
          setDatos(data);
          setError(null);
        })
        .catch((e) => {
          console.log("Error cargando datos:", e);
          if (activo) setError(e);
        })
        .finally(() => {
          if (activo) setCargando(false);
        });
      return () => {
        activo = false;
      };
      // `leer` se define fuera del componente en cada hook: es estable
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [versionDatos, intento]),
  );

  return {
    datos,
    setDatos,
    cargando,
    error,
    reintentar: () => {
      setCargando(true);
      setIntento((n) => n + 1);
    },
  };
}
