import { useEffect } from "react";
import { getEstadoRacha } from "../storage/racha";
import { escucharEscrituras } from "../sync/almacen";
import { useCargaEnFoco } from "./useCargaEnFoco";

// Racha general + avance de hoy (ver storage/racha.js).
//
// Además de recargar al ganar foco, se vuelve a leer cuando marcas algo en
// la MISMA pantalla (ej: un hábito en Hoy): así la tarjeta pasa de
// "falta hoy" a "hoy ya sumaste" al instante.
const CLAVES = /^(plan_mejora|tareas|actividades_\d{4})$/;

export function useRacha() {
  const carga = useCargaEnFoco(getEstadoRacha, null);
  const { setDatos } = carga;

  useEffect(() => {
    let temporizador = null;
    let activo = true;
    const dejar = escucharEscrituras((clave) => {
      if (!CLAVES.test(clave)) return;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        getEstadoRacha()
          .then((d) => activo && setDatos(d))
          .catch(() => {});
      }, 300);
    });
    return () => {
      activo = false;
      clearTimeout(temporizador);
      dejar();
    };
  }, [setDatos]);

  return { estado: carga.datos, cargando: carga.cargando };
}
