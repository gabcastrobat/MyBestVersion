import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { totalesDelDia } from "../comida/calculos";
import * as storage from "../storage/comida";
import { useVersionDatos } from "../sync/sesion";
import { hoy } from "../utils/fechas";

// Hook del módulo Comida. Mismo patrón que usePlan: cada acción llama al
// storage, que devuelve todo el estado ya guardado, y se pone en pantalla.
// { reloj: false } apaga el reloj del ayuno (la pantalla Hoy no lo necesita).
export function useComida({ reloj = true } = {}) {
  const versionDatos = useVersionDatos();
  const [comida, setComida] = useState(null);
  const [error, setError] = useState(null);
  // Fecha que se está viendo (se puede mirar días anteriores)
  const [fecha, setFecha] = useState(hoy());
  // Reloj para el ayuno: se actualiza cada 30 s mientras la pantalla vive
  const [ahora, setAhora] = useState(() => new Date());

  const cargar = useCallback(async (sigueActivo = () => true) => {
    try {
      const data = await storage.getComida();
      if (!sigueActivo()) return;
      setComida(data);
      setError(null);
    } catch (e) {
      console.log("Error cargando comida:", e);
      if (sigueActivo()) setError(e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      let activo = true;
      cargar(() => activo);
      return () => {
        activo = false;
      };
    }, [cargar, versionDatos]),
  );

  useEffect(() => {
    if (!reloj) return;
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, [reloj]);

  async function ejecutar(accion, ...args) {
    const r = await accion(...args);
    const nuevo = r?.comida ?? r;
    setComida(nuevo);
    return r;
  }

  const dia = comida?.dias[fecha] ?? { comidas: [], aguaMl: 0 };

  return {
    comida,
    cargando: comida === null && !error,
    error: comida === null ? error : null,
    reintentar: () => cargar(),
    fecha,
    setFecha,
    esHoy: fecha === hoy(),
    dia,
    totales: totalesDelDia(dia),
    ahora,
    recientes: comida ? storage.comidasRecientes(comida) : [],
    // Devuelve { comida, guardada } para que el cuy reaccione
    agregarComida: (datos) => ejecutar(storage.agregarComida, datos, fecha),
    editarComida: (id, cambios) =>
      ejecutar(storage.editarComida, fecha, id, cambios),
    eliminarComida: (id) => ejecutar(storage.eliminarComida, fecha, id),
    sumarAgua: (ml) => ejecutar(storage.sumarAgua, ml, fecha),
    iniciarAyuno: (horas) => ejecutar(storage.iniciarAyuno, horas),
    terminarAyuno: () => ejecutar(storage.terminarAyuno),
    cancelarAyuno: () => ejecutar(storage.cancelarAyuno),
    registrarPeso: (kg) => ejecutar(storage.registrarPeso, kg),
    guardarMetas: (metas, perfil) =>
      ejecutar(storage.guardarMetas, metas, perfil),
  };
}
