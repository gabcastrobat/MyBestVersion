import {
  ajustarDisponible,
  crearBolsillo,
  deleteIngreso,
  editarBolsillo,
  eliminarBolsillo,
  getBilletera,
  moverBolsillo,
  saveIngreso,
  updateIngreso,
} from "../storage/billetera";
import { useCargaEnFoco } from "./useCargaEnFoco";

const VACIA = { base: 0, ingresos: [], bolsillos: [], movimientos: [] };

/**
 * Ingresos, bolsillos y ajuste del saldo. Cada acción guarda y deja el
 * estado con lo que quedó en el teléfono (o lanza un Error con mensaje).
 */
export function useBilletera() {
  const { datos, setDatos, cargando, error, reintentar } = useCargaEnFoco(getBilletera, VACIA);

  // Envuelve una función de storage: guarda y refresca el estado
  const con =
    (fn) =>
    async (...args) => {
      const nueva = await fn(...args);
      setDatos({ ...nueva });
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
    eliminarBolsillo: con(eliminarBolsillo),
    mover: con(moverBolsillo),
    ajustar: con(ajustarDisponible),
  };
}
