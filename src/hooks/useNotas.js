import * as N from "../storage/notas";
import { useCargaEnFoco } from "./useCargaEnFoco";

/** Notas e ideas sueltas (aparte de las bitácoras). */
export function useNotas() {
  const { datos: notas, setDatos, cargando, error, reintentar } = useCargaEnFoco(
    N.getNotas,
    [],
  );

  async function aplicar(promesa) {
    const nuevas = await promesa;
    setDatos(nuevas);
    return nuevas;
  }

  return {
    notas,
    cargando,
    error,
    reintentar,
    crear: (datos) => aplicar(N.crearNota(datos)),
    editar: (id, datos) => aplicar(N.editarNota(id, datos)),
    alternarFijada: (id) => aplicar(N.alternarFijada(id)),
    borrar: (id) => aplicar(N.borrarNota(id)),
  };
}
