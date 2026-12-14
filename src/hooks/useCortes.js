import { useCallback, useEffect, useRef, useState } from "react";
import {
  borrarArchivo,
  borrarTodosLosArchivos,
  escribir,
  guardarImagen,
  guardarSelfie,
  leer,
  MAX_PRUEBAS,
} from "../cortes/guardado";
import { analizarRostro, prepararSelfie, probarCorte } from "../cortes/ia";

/**
 * Estado del probador de cortes: la selfie, el análisis del rostro y las
 * pruebas generadas. Todo se queda en el teléfono (ver cortes/guardado.js).
 */
export function useCortes() {
  const [estado, setEstado] = useState({ foto: null, analisis: null, pruebas: [] });
  const [cargando, setCargando] = useState(true);
  const [analizando, setAnalizando] = useState(false);
  // Nombre del corte que se está generando (null = ninguno)
  const [generando, setGenerando] = useState(null);
  const [error, setError] = useState("");
  const [restantes, setRestantes] = useState(null);
  // Base64 de la selfie: se calcula una vez y se reusa en cada prueba
  const selfie = useRef(null);
  // Copia siempre al día para guardar sin depender del render
  const actual = useRef(estado);

  useEffect(() => {
    leer()
      .then((d) => {
        actual.current = d;
        setEstado(d);
      })
      .finally(() => setCargando(false));
  }, []);

  const guardar = useCallback((cambio) => {
    const nuevo = { ...actual.current, ...cambio };
    actual.current = nuevo;
    setEstado(nuevo);
    escribir(nuevo).catch((e) => console.log("No se guardó cortes:", e?.message));
  }, []);

  const base64 = useCallback(async () => {
    if (!selfie.current) {
      if (!actual.current.foto) throw new Error("Primero toma una selfie.");
      selfie.current = await prepararSelfie(actual.current.foto);
    }
    return selfie.current;
  }, []);

  const analizar = useCallback(
    async (preferencia) => {
      setError("");
      setAnalizando(true);
      try {
        const r = await analizarRostro(await base64(), preferencia || undefined);
        guardar({ analisis: r });
      } catch (e) {
        setError(e.message || "No se pudo analizar tu rostro.");
      } finally {
        setAnalizando(false);
      }
    },
    [base64, guardar],
  );

  /** Nueva selfie: reemplaza la anterior y borra sus pruebas. */
  const usarFoto = useCallback(
    async (uri) => {
      setError("");
      borrarTodosLosArchivos();
      selfie.current = null;
      let guardada = uri;
      try {
        guardada = guardarSelfie(uri);
      } catch (e) {
        console.log("No se pudo copiar la selfie:", e?.message);
      }
      guardar({ foto: guardada, analisis: null, pruebas: [] });
      await analizar();
    },
    [analizar, guardar],
  );

  const probar = useCallback(
    async (corte, detalle) => {
      const nombre = corte.trim();
      if (!nombre || generando) return null;
      setError("");
      setGenerando(nombre);
      try {
        const r = await probarCorte(await base64(), nombre, detalle);
        const id = `p${Date.now()}`;
        const prueba = {
          id,
          corte: nombre,
          uri: guardarImagen(r.imagen, r.mime, id),
          fecha: new Date().toISOString(),
        };
        const pruebas = [prueba, ...actual.current.pruebas];
        pruebas.slice(MAX_PRUEBAS).forEach((p) => borrarArchivo(p.uri));
        guardar({ pruebas: pruebas.slice(0, MAX_PRUEBAS) });
        setRestantes(r.restantes ?? null);
        return prueba;
      } catch (e) {
        setError(e.message || "No se pudo generar la foto.");
        return null;
      } finally {
        setGenerando(null);
      }
    },
    [base64, generando, guardar],
  );

  const borrarPrueba = useCallback(
    (id) => {
      const p = actual.current.pruebas.find((x) => x.id === id);
      if (p) borrarArchivo(p.uri);
      guardar({ pruebas: actual.current.pruebas.filter((x) => x.id !== id) });
    },
    [guardar],
  );

  const borrarTodo = useCallback(() => {
    borrarTodosLosArchivos();
    selfie.current = null;
    setError("");
    guardar({ foto: null, analisis: null, pruebas: [] });
  }, [guardar]);

  return {
    ...estado,
    cargando,
    analizando,
    generando,
    error,
    restantes,
    usarFoto,
    analizar,
    probar,
    borrarPrueba,
    borrarTodo,
  };
}
