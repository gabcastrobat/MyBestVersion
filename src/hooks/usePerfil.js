import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { getPerfil, savePerfil } from "../storage/perfil";
import { useVersionDatos } from "../sync/sesion";

export function usePerfil() {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [perfil, setPerfil] = useState({
    nombre: "",
    email: "",
    telefono: "",
    foto: null,
  });
  const [cargando, setCargando] = useState(true);

  useFocusEffect(
    useCallback(() => {
      // Liga esta recarga a `versionDatos`: se repite cuando llegan datos de la nube
      if (versionDatos < 0) return;
      let activo = true;
      getPerfil().then((data) => {
        if (activo) {
          setPerfil(data);
          setCargando(false);
        }
      });
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  async function guardar(datos) {
    const actualizado = await savePerfil(datos);
    setPerfil(actualizado);
  }

  return { perfil, cargando, guardar };
}
