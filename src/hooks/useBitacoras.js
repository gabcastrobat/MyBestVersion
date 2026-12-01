import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  deleteBitacora,
  getBitacoras,
  saveBitacora,
  updateBitacora,
} from "../storage/bitacoras";
import { useVersionDatos } from "../sync/sesion";

export function useBitacoras() {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [bitacoras, setBitacoras] = useState([]);
  const [cargando, setCargando] = useState(true);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      let activo = true;
      getBitacoras().then((data) => {
        if (activo) {
          setBitacoras(data);
          setCargando(false);
        }
      });
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  async function agregar(datos) {
    setBitacoras(await saveBitacora(datos));
  }

  async function editar(id, datos) {
    setBitacoras(await updateBitacora(id, datos));
  }

  async function eliminar(id) {
    setBitacoras(await deleteBitacora(id));
  }

  return { bitacoras, cargando, agregar, editar, eliminar };
}
