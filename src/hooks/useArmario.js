import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { obtenerClima } from "../armario/clima";
import {
  alternarFavorito,
  borrarTodo,
  eliminarEjemplos,
  eliminarPrenda,
  getAjustes,
  getFavoritos,
  getHistorial,
  getPrendas,
  getValoraciones,
  guardarAjustes,
  guardarPrenda,
  guardarPrendas,
  guardarValoracion,
  registrarUso,
  AJUSTES_INICIALES,
} from "../storage/armario";
import { useVersionDatos } from "../sync/sesion";

/** Estado completo del Armario + acciones. */
export function useArmario() {
  // Sube cuando llegan datos de otro dispositivo → se vuelve a leer
  const versionDatos = useVersionDatos();
  const [prendas, setPrendas] = useState([]);
  const [favoritos, setFavoritos] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [valoraciones, setValoraciones] = useState([]);
  const [ajustes, setAjustes] = useState(AJUSTES_INICIALES);
  const [cargando, setCargando] = useState(true);
  const [clima, setClima] = useState(null);
  const [cargandoClima, setCargandoClima] = useState(false);

  useFocusEffect(
    useCallback(() => {
      // Liga esta recarga a `versionDatos`: se repite cuando llegan datos de la nube
      if (versionDatos < 0) return;
      let activo = true;
      Promise.all([getPrendas(), getFavoritos(), getHistorial(), getValoraciones(), getAjustes()]).then(
        ([p, f, h, v, a]) => {
          if (!activo) return;
          setPrendas(p);
          setFavoritos(f);
          setHistorial(h);
          setValoraciones(v);
          setAjustes(a);
          setCargando(false);
        },
      );
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  const ciudadClave = ajustes.ciudad ? `${ajustes.ciudad.lat},${ajustes.ciudad.lon}` : "";
  const ciudad = ajustes.ciudad;

  const refrescarClima = useCallback(
    async (forzar = false) => {
      setCargandoClima(true);
      try {
        setClima(await obtenerClima(ciudad, { forzar }));
      } finally {
        setCargandoClima(false);
      }
    },
    // ciudadClave basta: el objeto ciudad cambia de identidad en cada carga
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ciudadClave],
  );

  useEffect(() => {
    if (!cargando) refrescarClima();
  }, [cargando, refrescarClima]);

  return {
    prendas,
    favoritos,
    historial,
    valoraciones,
    ajustes,
    cargando,
    clima,
    cargandoClima,
    refrescarClima,
    async guardar(prenda) {
      setPrendas(await guardarPrenda(prenda));
    },
    async eliminar(id) {
      setPrendas(await eliminarPrenda(id));
    },
    async cargarEjemplos(lista) {
      setPrendas(await guardarPrendas(lista));
    },
    async quitarEjemplos() {
      setPrendas(await eliminarEjemplos());
    },
    async favorito(outfit) {
      setFavoritos(await alternarFavorito(outfit));
    },
    async usar(outfit, contexto) {
      const r = await registrarUso(outfit, contexto);
      setHistorial(r.historial);
      setPrendas(r.prendas);
      return r.entrada;
    },
    async valorar(valoracion) {
      setValoraciones(await guardarValoracion(valoracion));
      setAjustes(await getAjustes());
    },
    async ajustar(cambios) {
      setAjustes(await guardarAjustes(cambios));
    },
    async reiniciar() {
      await borrarTodo();
      setPrendas([]);
      setFavoritos([]);
      setHistorial([]);
      setValoraciones([]);
      setAjustes(AJUSTES_INICIALES);
    },
  };
}
