import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { agruparPorDia, ocurrencias } from "../calendario/ics";
import {
  agregarCalendarioExterno,
  editarCalendarioExterno,
  getCalendariosExternos,
  getEventosExternos,
  quitarCalendarioExterno,
  refrescarCalendariosExternos,
} from "../storage/calendariosExternos";
import { hoy, sumarDias } from "../utils/fechas";
import { useCargaEnFoco } from "./useCargaEnFoco";

// Ventana que se calcula: lo que el calendario puede mostrar de Google.
// Más allá (navegar a un año de distancia) no aparecen, para no gastar batería.
const DIAS_ATRAS = 120;
const DIAS_ADELANTE = 400;

async function leer() {
  const calendarios = await getCalendariosExternos();
  const h = hoy();
  const desde = sumarDias(h, -DIAS_ATRAS);
  const hasta = sumarDias(h, DIAS_ADELANTE);
  const porDia = {};
  for (const c of calendarios) {
    const eventos = await getEventosExternos(c.id);
    const dias = agruparPorDia(ocurrencias(eventos, desde, hasta), desde, hasta);
    for (const [fecha, lista] of Object.entries(dias)) {
      const destino = (porDia[fecha] ??= []);
      for (const e of lista) destino.push({ ...e, calId: c.id, color: c.color, calNombre: c.nombre });
    }
  }
  return { calendarios, porDia };
}

/**
 * Calendarios de Google (u otro .ics) que se ven en el Calendario.
 * Al ganar foco lee lo guardado y, si pasó un rato, los vuelve a descargar.
 */
export function useCalendariosExternos() {
  const { datos, reintentar } = useCargaEnFoco(leer, { calendarios: [], porDia: {} });
  const [actualizando, setActualizando] = useState(false);

  async function actualizar(forzar) {
    setActualizando(true);
    try {
      if (await refrescarCalendariosExternos({ forzar })) reintentar();
    } finally {
      setActualizando(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      // En segundo plano: si no hay internet se quedan los eventos guardados
      actualizar(false).catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  return {
    calendarios: datos.calendarios,
    porDia: datos.porDia,
    actualizando,
    actualizar: () => actualizar(true),
    agregar: async (cal) => {
      const nuevo = await agregarCalendarioExterno(cal);
      reintentar();
      return nuevo;
    },
    editar: async (id, cambios) => {
      await editarCalendarioExterno(id, cambios);
      reintentar();
    },
    quitar: async (id) => {
      await quitarCalendarioExterno(id);
      reintentar();
    },
  };
}
