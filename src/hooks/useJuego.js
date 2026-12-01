import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import * as storage from "../storage/juego";
import { useVersionDatos } from "../sync/sesion";

// Estado del juego (nivel, XP, oro, salud...). Recarga al ganar foco, cuando
// llegan datos de la nube y cada vez que el juego avisa de un cambio
// (ej: marcaste una tarea en la misma pantalla).
export function useJuego() {
  const versionDatos = useVersionDatos();
  const [juego, setJuego] = useState(null);

  const cargar = useCallback(async () => {
    setJuego(await storage.getJuego());
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      cargar();
    }, [cargar, versionDatos]),
  );

  useEffect(() => storage.escucharJuego(() => cargar()), [cargar]);

  async function ejecutar(accion, ...args) {
    const nuevo = await accion(...args);
    setJuego(nuevo);
    return nuevo;
  }

  return {
    juego,
    comprar: (id) => ejecutar(storage.comprarArticulo, id),
    canjear: (id) => ejecutar(storage.canjearRecompensa, id),
    crearRecompensa: (datos) => ejecutar(storage.crearRecompensa, datos),
    eliminarRecompensa: (id) => ejecutar(storage.eliminarRecompensa, id),
    cambiarDescanso: (activo) => ejecutar(storage.cambiarDescanso, activo),
  };
}
