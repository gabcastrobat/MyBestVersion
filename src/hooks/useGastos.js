import { aplicarFijos } from "../storage/billetera";
import {
  deleteGasto,
  getGastos,
  getPresupuesto,
  saveGasto,
  setPresupuesto,
  updateGasto,
} from "../storage/gastos";
import { useCargaEnFoco } from "./useCargaEnFoco";

// Antes de leer se registran los gastos fijos que ya tocaban (así Hoy y
// Gastos los muestran aunque no hayas abierto "Mi plata")
async function leerGastos() {
  await aplicarFijos().catch((e) => console.log("Error aplicando gastos fijos:", e));
  return getGastos();
}

export function useGastos() {
  const {
    datos: gastos,
    setDatos: setGastos,
    cargando,
    error,
    reintentar,
  } = useCargaEnFoco(leerGastos, []);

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

/** Presupuesto mensual: { presupuesto: number|null, guardar(monto|null) } */
export function usePresupuesto() {
  const { datos, setDatos } = useCargaEnFoco(getPresupuesto, { mensual: null });

  async function guardar(mensual) {
    setDatos(await setPresupuesto(mensual));
  }

  return { presupuesto: datos.mensual, guardar };
}
