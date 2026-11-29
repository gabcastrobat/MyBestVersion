import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { deleteGasto, getGastos, saveGasto } from "../storage/gastos";
import { useVersionDatos } from "../sync/sesion";

export function useGastos() {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [gastos, setGastos] = useState([]);
  const [cargando, setCargando] = useState(true);

  useFocusEffect(
    useCallback(() => {
      // Liga esta recarga a `versionDatos`: se repite cuando llegan datos de la nube
      if (versionDatos < 0) return;
      let activo = true;
      getGastos().then((data) => {
        if (activo) {
          setGastos(data);
          setCargando(false);
        }
      });
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  async function agregar(gasto) {
    const nuevo = await saveGasto(gasto);
    setGastos((prev) => [...prev, nuevo]);
    return nuevo;
  }

  async function eliminar(id) {
    const filtrados = await deleteGasto(id);
    setGastos(filtrados);
  }

  return { gastos, cargando, agregar, eliminar };
}
