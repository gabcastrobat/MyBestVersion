import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { reprogramarAlarmas } from "../storage/programadorAlarmas";
import {
  cancelarRecordatoriosHabitos,
  reprogramarRecordatoriosHabitos,
} from "../storage/recordatoriosHabitos";
import { cancelarOrganizar } from "../storage/recordatoriosOrganizar";
import { limpiarRacha } from "../racha/refrescar";
import almacen from "./almacen";
import { escucharCambiosExternos } from "./cambiosExternos";
import { llamar } from "./api";
import {
  borrarDatosLocales,
  configurarSync,
  detenerSync,
  hayPendientes,
  sincronizar,
  subirTodo,
} from "./motor";
import { borrarToken, guardarToken, leerToken } from "./token";

// Sesión de la cuenta + versión de los datos. Cuando baja algo de la nube,
// `versionDatos` sube y los hooks vuelven a leer del almacenamiento.

const K_USUARIO_SESION = "sesion_usuario";
const SesionContext = createContext(null);

export function SesionProvider({ children }) {
  const [estado, setEstado] = useState("cargando"); // cargando | sin_sesion | con_sesion
  const [usuario, setUsuario] = useState(null);
  const [versionDatos, setVersionDatos] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [ultimaSync, setUltimaSync] = useState(null);
  const tokenRef = useRef(null);

  const alBajar = useCallback((claves) => {
    setVersionDatos((v) => v + 1);
    if (claves.includes("alarmas")) {
      reprogramarAlarmas().catch((e) => console.log("Error programando alarmas:", e));
    }
    // Hábitos creados, editados o borrados en otro dispositivo
    if (claves.includes("plan_mejora")) reprogramarRecordatoriosHabitos();
  }, []);

  const olvidarSesion = useCallback(async () => {
    detenerSync();
    tokenRef.current = null;
    await borrarToken();
    await AsyncStorage.removeItem(K_USUARIO_SESION);
    setUsuario(null);
    setEstado("sin_sesion");
  }, []);

  const activar = useCallback(
    (token, u) => {
      tokenRef.current = token;
      configurarSync({ token, usuarioId: u.id, alBajar, alExpirar: olvidarSesion });
      setUsuario(u);
      setEstado("con_sesion");
    },
    [alBajar, olvidarSesion],
  );

  const sincronizarAhora = useCallback(async () => {
    setSincronizando(true);
    const r = await sincronizar();
    setSincronizando(false);
    if (r.ok) setUltimaSync(new Date());
    return r;
  }, []);

  // Al abrir la app: si hay sesión guardada se entra directo (funciona sin
  // internet) y se sincroniza en segundo plano.
  useEffect(() => {
    (async () => {
      const [token, raw] = await Promise.all([leerToken(), AsyncStorage.getItem(K_USUARIO_SESION)]);
      if (!token || !raw) return setEstado("sin_sesion");
      activar(token, JSON.parse(raw));
      sincronizarAhora();
    })();
  }, [activar, sincronizarAhora]);

  // Cambios hechos fuera de las pantallas (ej: un hábito marcado desde el
  // widget con la app abierta en segundo plano): los hooks vuelven a leer
  useEffect(() => escucharCambiosExternos(() => setVersionDatos((v) => v + 1)), []);

  // Al volver a la app desde otra (o desde la otra pantalla del celular)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && tokenRef.current) sincronizarAhora();
    });
    return () => sub.remove();
  }, [sincronizarAhora]);

  async function entrarCon(ruta, cuerpo) {
    const { token, usuario: u } = await llamar(ruta, { metodo: "POST", cuerpo });
    await guardarToken(token);
    await AsyncStorage.setItem(K_USUARIO_SESION, JSON.stringify(u));
    activar(token, u);
    // La primera sincronización baja la nube antes de subir nada (ver
    // prepararCuenta en motor.js). Si falla por falta de internet, se
    // completa sola en la siguiente sincronización.
    await sincronizarAhora();
    await completarPerfil(u);
    reprogramarAlarmas().catch(() => {});
    reprogramarRecordatoriosHabitos();
    setVersionDatos((v) => v + 1);
  }

  const valor = useMemo(
    () => ({
      estado,
      usuario,
      versionDatos,
      sincronizando,
      ultimaSync,
      sincronizarAhora,
      entrar: (email, password) => entrarCon("/auth/login", { email, password }),
      registrarse: (nombre, email, password) =>
        entrarCon("/auth/registro", { nombre, email, password }),
      /**
       * Cambia la contraseña. El servidor invalida los tokens viejos (los
       * otros dispositivos tendrán que volver a entrar) y devuelve uno nuevo.
       */
      async cambiarPassword(actual, nueva) {
        const { token } = await llamar("/auth/password", {
          metodo: "POST",
          token: tokenRef.current,
          cuerpo: { actual, nueva },
        });
        await guardarToken(token);
        activar(token, usuario);
      },
      /**
       * Borra la cuenta y todos sus datos en la nube, y deja el dispositivo
       * limpio. No se puede deshacer.
       */
      async borrarCuenta(password) {
        await llamar("/auth/cuenta", {
          metodo: "DELETE",
          token: tokenRef.current,
          cuerpo: { password },
        });
        await borrarDatosLocales();
        await olvidarSesion();
        await reprogramarAlarmas().catch(() => {});
        await cancelarRecordatoriosHabitos().catch(() => {});
        await cancelarOrganizar().catch(() => {});
        await limpiarRacha();
        setVersionDatos((v) => v + 1);
      },
      /**
       * Cierra la sesión y borra los datos de este dispositivo (quedan en la
       * nube). Lanza si hay cambios sin subir, salvo con { forzar: true }.
       */
      async salir({ forzar = false } = {}) {
        if (!forzar) {
          try {
            await subirTodo();
          } catch {}
          if (await hayPendientes()) {
            throw new Error("Hay cambios sin subir. Conéctate a internet o ciérrala de todos modos.");
          }
        }
        await borrarDatosLocales();
        await olvidarSesion();
        await reprogramarAlarmas().catch(() => {});
        await cancelarRecordatoriosHabitos().catch(() => {});
        await cancelarOrganizar().catch(() => {});
        await limpiarRacha();
        setVersionDatos((v) => v + 1);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [estado, usuario, versionDatos, sincronizando, ultimaSync, sincronizarAhora, olvidarSesion, activar],
  );

  return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
}

// Si el perfil está vacío, se llena con los datos de la cuenta
async function completarPerfil(u) {
  const raw = await almacen.getItem("perfil");
  const perfil = raw ? JSON.parse(raw) : { nombre: "", email: "", telefono: "" };
  if (perfil.nombre && perfil.email) return;
  await almacen.setItem(
    "perfil",
    JSON.stringify({ ...perfil, nombre: perfil.nombre || u.nombre, email: perfil.email || u.email }),
  );
}

export function useSesion() {
  const ctx = useContext(SesionContext);
  if (!ctx) throw new Error("useSesion debe usarse dentro de <SesionProvider>");
  return ctx;
}

/** Cambia cada vez que llegan datos nuevos de la nube. */
export function useVersionDatos() {
  return useContext(SesionContext)?.versionDatos ?? 0;
}
