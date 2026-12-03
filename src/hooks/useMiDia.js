import {
  agregarItem,
  agregarVariosARutina,
  borrarItem,
  editarItem,
  getMiDia,
  marcarItem,
} from "../storage/miDia";
import { reprogramarMiDia } from "../storage/recordatoriosOrganizar";
import { useCargaEnFoco } from "./useCargaEnFoco";

/**
 * Datos de "Mi día". Cada cambio guarda, actualiza la pantalla y rehace los
 * avisos (en segundo plano: la pantalla no espera a las notificaciones).
 */
export function useMiDia() {
  const { datos, setDatos, cargando, error, reintentar } = useCargaEnFoco(getMiDia, null);

  async function aplicar(promesa) {
    const nuevos = await promesa;
    setDatos(nuevos);
    reprogramarMiDia();
    return nuevos;
  }

  return {
    datos,
    cargando,
    error,
    reintentar,
    agregar: (item, opciones) => aplicar(agregarItem(item, opciones)),
    agregarVarios: (items) => aplicar(agregarVariosARutina(items)),
    editar: (id, cambios, opciones) => aplicar(editarItem(id, cambios, opciones)),
    borrar: (id) => aplicar(borrarItem(id)),
    marcar: (id, fecha) => aplicar(marcarItem(id, fecha)),
  };
}
