import {
  ajustarDisponible,
  aplicarFijos,
  crearBolsillo,
  crearFijo,
  deleteIngreso,
  editarBolsillo,
  editarFijo,
  eliminarBolsillo,
  eliminarFijo,
  getBilletera,
  moverBolsillo,
  saveIngreso,
  updateIngreso,
} from "../storage/billetera";
import { reprogramarRecordatoriosFijos } from "../storage/recordatoriosFijos";
import { useCargaEnFoco } from "./useCargaEnFoco";

const VACIA = { base: 0, ingresos: [], bolsillos: [], movimientos: [], fijos: [] };

// Antes de leer se registran los gastos fijos que ya tocaban
async function leer() {
  await aplicarFijos().catch((e) => console.log("Error aplicando gastos fijos:", e));
  return getBilletera();
}

/**
 * Ingresos, bolsillos, gastos fijos y ajuste del saldo. Cada acción guarda y
 * deja el estado con lo que quedó en el teléfono (o lanza un Error con mensaje).
 */
export function useBilletera() {
  const { datos, setDatos, cargando, error, reintentar } = useCargaEnFoco(leer, VACIA);

  // Envuelve una función de storage: guarda y refresca el estado
  const con =
    (fn) =>
    async (...args) => {
      const nueva = await fn(...args);
      setDatos({ ...nueva });
      return nueva;
    };

  // Los fijos además registran lo pendiente y rehacen sus avisos
  const conFijos =
    (fn) =>
    async (...args) => {
      await fn(...args);
      await aplicarFijos();
      const nueva = await getBilletera();
      setDatos(nueva);
      reprogramarRecordatoriosFijos();
      return nueva;
    };

  return {
    billetera: datos,
    cargando,
    error,
    reintentar,
    agregarIngreso: con(saveIngreso),
    editarIngreso: con(updateIngreso),
    eliminarIngreso: con(deleteIngreso),
    crearBolsillo: con(crearBolsillo),
    editarBolsillo: con(editarBolsillo),
    eliminarBolsillo: conFijos(eliminarBolsillo),
    mover: con(moverBolsillo),
    ajustar: con(ajustarDisponible),
    crearFijo: conFijos(crearFijo),
    editarFijo: conFijos(editarFijo),
    eliminarFijo: conFijos(eliminarFijo),
  };
}
