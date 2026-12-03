import { getPerfil, savePerfil } from "../storage/perfil";
import { useCargaEnFoco } from "./useCargaEnFoco";

const VACIO = { nombre: "", email: "", telefono: "", foto: null };

export function usePerfil() {
  const {
    datos: perfil,
    setDatos: setPerfil,
    cargando,
    error,
    reintentar,
  } = useCargaEnFoco(getPerfil, VACIO);

  async function guardar(datos) {
    setPerfil(await savePerfil(datos));
  }

  return { perfil, cargando, error, reintentar, guardar };
}
