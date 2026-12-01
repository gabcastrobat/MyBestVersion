import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { cerrarDiasPendientes } from "../storage/cierreDiario";
import * as storage from "../storage/personaje";
import { useVersionDatos } from "../sync/sesion";

// Hook del personaje (nivel, XP, oro, vida, logros, tienda).
// - Al ganar foco: hace el cierre de días pendientes y recarga.
// - Escucha los premios que se dan en otras pantallas (escucharJuego) para
//   que las barras se muevan al instante, sin esperar al siguiente foco.
export function usePersonaje() {
  const versionDatos = useVersionDatos();
  const [personaje, setPersonaje] = useState(null);
  // Resumen del último cierre: { dias: [{ fecha, fallados, dano, perfecto }] }
  const [cierre, setCierre] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      let activo = true;
      (async () => {
        const r = await cerrarDiasPendientes();
        const p = await storage.getPersonaje();
        if (!activo) return;
        if (r?.dias?.some((d) => d.dano > 0)) setCierre(r);
        setPersonaje(p);
      })();
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  useEffect(() => storage.escucharJuego((_efecto, p) => setPersonaje(p)), []);

  async function ejecutar(accion, ...args) {
    const r = await accion(...args);
    const p = r?.personaje ?? r;
    setPersonaje(p);
    return p;
  }

  return {
    personaje,
    cargando: personaje === null,
    cierre,
    cerrarAvisoCierre: () => setCierre(null),
    // Lanza si no alcanza el oro: la pantalla muestra el mensaje
    canjear: (id) => ejecutar(storage.canjear, id),
    crearRecompensa: (datos) => ejecutar(storage.crearRecompensa, datos),
    editarRecompensa: (id, datos) =>
      ejecutar(storage.editarRecompensa, id, datos),
    eliminarRecompensa: (id) => ejecutar(storage.eliminarRecompensa, id),
    // Antes de cambiarlo se cierran los días pendientes con el modo que
    // estaba: activar el descanso hoy no perdona lo que ya pasó, y apagarlo
    // no castiga los días en que estuvo prendido.
    cambiarDescanso: async (activo) => {
      await cerrarDiasPendientes();
      return ejecutar(storage.cambiarDescanso, activo);
    },
  };
}
