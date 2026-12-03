import * as L from "../storage/listas";
import { reprogramarListas } from "../storage/recordatoriosOrganizar";
import { useCargaEnFoco } from "./useCargaEnFoco";

/**
 * Listas de compras y de cosas que llevar. Tras cada cambio se rehacen los
 * avisos: el texto de la notificación dice lo que falta, así que marcar un
 * ítem también lo actualiza.
 */
export function useListas() {
  const { datos: listas, setDatos, cargando, error, reintentar } = useCargaEnFoco(
    L.getListas,
    [],
  );

  async function aplicar(promesa) {
    const nuevas = await promesa;
    setDatos(nuevas);
    reprogramarListas();
    return nuevas;
  }

  return {
    listas,
    cargando,
    error,
    reintentar,
    async crear(datos) {
      const nueva = await L.crearLista(datos);
      setDatos((prev) => [nueva, ...prev]);
      return nueva;
    },
    editar: (id, cambios) => aplicar(L.editarLista(id, cambios)),
    borrar: (id) => aplicar(L.borrarLista(id)),
    fijarRecordatorio: (id, fecha) => aplicar(L.fijarRecordatorio(id, fecha)),
    agregarItems: (id, texto) => aplicar(L.agregarItems(id, texto)),
    editarItem: (id, itemId, texto) => aplicar(L.editarItem(id, itemId, texto)),
    marcarItem: (id, itemId) => aplicar(L.marcarItem(id, itemId)),
    borrarItem: (id, itemId) => aplicar(L.borrarItem(id, itemId)),
    desmarcarTodo: (id) => aplicar(L.desmarcarTodo(id)),
    borrarMarcados: (id) => aplicar(L.borrarMarcados(id)),
  };
}
