import { deleteGasto, getGastos, saveGasto, updateGasto } from "../storage/gastos";
import { useCargaEnFoco } from "./useCargaEnFoco";

export function useGastos() {
  const {
    datos: gastos,
    setDatos: setGastos,
    cargando,
    error,
    reintentar,
  } = useCargaEnFoco(getGastos, []);

  async function agregar(gasto) {
    const nuevo = await saveGasto(gasto);
    setGastos((prev) => [...prev, nuevo]);
    return nuevo;
  }

  async function editar(id, cambios) {
    setGastos(await updateGasto(id, cambios));
  }

  async function eliminar(id) {
    setGastos(await deleteGasto(id));
  }

  return { gastos, cargando, error, reintentar, agregar, editar, eliminar };
}
