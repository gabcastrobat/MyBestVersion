import { useCallback, useEffect, useRef, useState } from "react";
import {
  borrarTodosLosArchivos,
  escribir,
  guardarSelfie,
  leer,
} from "../cortes/guardado";
import { analizarRostro, prepararSelfie } from "../cortes/ia";

/**
 * Estado del probador de cortes: la selfie y el análisis del rostro. Todo se
 * queda en el teléfono (ver cortes/guardado.js). La foto con el corte la genera
 * la persona en la app de Gemini (ver cortes/prompt.js).
 */
export function useCortes() {
  const [estado, setEstado] = useState({ foto: null, analisis: null, pruebas: [] });
  const [cargando, setCargando] = useState(true);
  const [analizando, setAnalizando] = useState(false);
  const [error, setError] = useState("");
  // Base64 de la selfie: se calcula una vez y se reusa al reanalizar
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
    error,
    usarFoto,
    analizar,
    borrarTodo,
  };
}
