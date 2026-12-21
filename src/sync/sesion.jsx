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
import { cancelarRecordatoriosFijos } from "../storage/recordatoriosFijos";
import { CLAVES_SENSIBLES, POLITICA_VERSION } from "../utils/legal.js";
import almacen, { marcarPendientes, permitirSensibles, quitarPendientes } from "./almacen";
import { escucharCambiosExternos } from "./cambiosExternos";
import { llamar } from "./api";
import { cerrarGoogle, pedirTokenGoogle } from "./google";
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
// Lo último que dijo el servidor de las autorizaciones de datos de esta
// cuenta: { tratamiento: versión aceptada | null, sensibles: boolean }.
// Sirve sin internet; se borra al cerrar sesión.
const K_LEGAL = "legal_estado";
const SesionContext = createContext(null);

export function SesionProvider({ children }) {
  const [estado, setEstado] = useState("cargando"); // cargando | sin_sesion | con_sesion
  const [usuario, setUsuario] = useState(null);
  const [versionDatos, setVersionDatos] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [ultimaSync, setUltimaSync] = useState(null);
  // Aviso de la última sincronización que salió bien (ej: datos demasiado
  // grandes para subir). Viene también de las automáticas.
  const [avisoSync, setAvisoSync] = useState(null);
  const tokenRef = useRef(null);
  // Autorizaciones de datos (Ley 1581). null = aún no se sabe (sin internet
  // y sin nada guardado): en ese caso no se bloquea la app.
  // { tratamiento, sensibles, autorizaciones, eventos }
  const [legal, setLegal] = useState(null);
  const legalRef = useRef(null);

  const ponerLegal = useCallback((nuevo) => {
    legalRef.current = nuevo;
    permitirSensibles(!!nuevo?.sensibles);
    setLegal(nuevo);
  }, []);

  /** Aplica la respuesta de GET/POST /api/legal. */
  const aplicarLegal = useCallback(
    async (d) => {
      const antes = legalRef.current;
      const nuevo = {
        tratamiento: d.vigentes?.tratamiento ? d.politica : null,
        sensibles: !!d.vigentes?.sensibles,
        autorizaciones: d.autorizaciones ?? {},
        eventos: d.eventos ?? [],
      };
      ponerLegal(nuevo);
      if (!nuevo.sensibles) {
        await quitarPendientes(CLAVES_SENSIBLES);
      } else if (antes && antes.sensibles === false) {
        // Recién autorizados en ESTE teléfono: lo que se guardó solo aquí
        // sube a la nube. Antes se copia aparte por si otro dispositivo
        // tenía su propia versión (gana la última que llega).
        const pares = (await AsyncStorage.multiGet(CLAVES_SENSIBLES)).filter(([, v]) => v != null);
        for (const [k, v] of pares) await AsyncStorage.setItem(`respaldo_local_${k}`, v);
        await marcarPendientes(pares.map(([k]) => k));
      }
      await AsyncStorage.setItem(
        K_LEGAL,
        JSON.stringify({ tratamiento: nuevo.tratamiento, sensibles: nuevo.sensibles }),
      );
      return d;
    },
    [ponerLegal],
  );

  /** Pregunta al servidor el estado de las autorizaciones. Sin internet: null. */
  const refrescarLegal = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return null;
    try {
      return await aplicarLegal(await llamar("/legal", { token }));
    } catch {
      return null;
    }
  }, [aplicarLegal]);

  // El servidor rechazó la sincronización por falta de autorización
  const alFaltaAutorizacion = useCallback(
    (datos) => {
      if (datos?.autorizacion !== "tratamiento") return;
      ponerLegal({
        sensibles: false,
        autorizaciones: {},
        eventos: [],
        ...legalRef.current,
        tratamiento: null,
      });
    },
    [ponerLegal],
  );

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
    await AsyncStorage.multiRemove([K_USUARIO_SESION, K_LEGAL]);
    legalRef.current = null;
    permitirSensibles(false);
    setLegal(null);
    setUsuario(null);
    setUltimaSync(null);
    setAvisoSync(null);
    setEstado("sin_sesion");
  }, []);

  // Resultado de cada sincronización, la haya pedido quien sea
  const alTerminarSync = useCallback((r) => {
    if (!r.ok) return;
    setUltimaSync(new Date());
    setAvisoSync(r.aviso ?? null);
  }, []);

  const activar = useCallback(
    (token, u) => {
      tokenRef.current = token;
      configurarSync({
        token,
        usuarioId: u.id,
        alBajar,
        alExpirar: olvidarSesion,
        alFaltaAutorizacion,
        alTerminar: alTerminarSync,
      });
      setUsuario(u);
      setEstado("con_sesion");
    },
    [alBajar, olvidarSesion, alFaltaAutorizacion, alTerminarSync],
  );

  const sincronizarAhora = useCallback(async () => {
    setSincronizando(true);
    const r = await sincronizar();
    setSincronizando(false);
    // La hora y el aviso los pone alTerminarSync
    return r;
  }, []);

  // Al abrir la app: si hay sesión guardada se entra directo (funciona sin
  // internet) y se sincroniza en segundo plano.
  useEffect(() => {
    (async () => {
      const [token, raw, rawLegal] = await Promise.all([
        leerToken(),
        AsyncStorage.getItem(K_USUARIO_SESION),
        AsyncStorage.getItem(K_LEGAL),
      ]);
      if (!token || !raw) return setEstado("sin_sesion");
      // Lo guardado manda mientras llega la respuesta del servidor
      if (rawLegal) ponerLegal({ autorizaciones: {}, eventos: [], ...JSON.parse(rawLegal) });
      activar(token, JSON.parse(raw));
      sincronizarAhora();
      refrescarLegal();
      // Datos de la cuenta al día (ej: si ya tiene contraseña). Sin internet
      // no pasa nada: se queda con lo guardado.
      llamar("/auth/yo", { token })
        .then(({ usuario: u }) => guardarUsuario(u))
        .catch(() => {});
    })();
  }, [activar, sincronizarAhora, ponerLegal, refrescarLegal]);

  async function guardarUsuario(u) {
    await AsyncStorage.setItem(K_USUARIO_SESION, JSON.stringify(u));
    setUsuario(u);
  }

  /** Token nuevo para ESTE dispositivo (tras cambiar o crear la contraseña). */
  async function renovar(token, u) {
    await guardarToken(token);
    await AsyncStorage.setItem(K_USUARIO_SESION, JSON.stringify(u));
    activar(token, u);
  }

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
    // Primero las autorizaciones: sin la de tratamiento no se sincroniza
    // (se pide en PantallaAutorizacion y se sincroniza al aceptar).
    const l = await refrescarLegal();
    // La primera sincronización baja la nube antes de subir nada (ver
    // prepararCuenta en motor.js). Si falla por falta de internet, se
    // completa sola en la siguiente sincronización.
    if (l?.vigentes?.tratamiento !== false) await sincronizarAhora();
    await completarPerfil(u);
    reprogramarAlarmas().catch(() => {});
    reprogramarRecordatoriosHabitos();
    setVersionDatos((v) => v + 1);
  }

  const necesitaAutorizacion = !!legal && legal.tratamiento !== POLITICA_VERSION;

  const valor = useMemo(
    () => ({
      estado,
      legal,
      /** Falta aceptar la Política de Tratamiento (o cambió de versión). */
      necesitaAutorizacion,
      refrescarLegal,
      /**
       * Acepta la política (y confirma la mayoría de edad) y decide sobre los
       * datos sensibles. Después sincroniza.
       */
      async aceptarPolitica({ sensibles }) {
        const token = tokenRef.current;
        await llamar("/legal", {
          metodo: "POST",
          token,
          cuerpo: { tipo: "tratamiento", otorgada: true, edad: true },
        });
        await aplicarLegal(
          await llamar("/legal", {
            metodo: "POST",
            token,
            cuerpo: { tipo: "sensibles", otorgada: !!sensibles },
          }),
        );
        await sincronizarAhora();
        setVersionDatos((v) => v + 1);
      },
      /** Da o retira la autorización de datos sensibles. Retirarla los borra de la nube. */
      async cambiarSensibles(si) {
        await aplicarLegal(
          await llamar("/legal", {
            metodo: "POST",
            token: tokenRef.current,
            cuerpo: { tipo: "sensibles", otorgada: !!si },
          }),
        );
        if (si) await sincronizarAhora();
      },
      /** Cierra la sesión en todos los demás dispositivos; este sigue adentro. */
      async cerrarOtrasSesiones() {
        const { token, usuario: u } = await llamar("/auth/sesiones", {
          metodo: "POST",
          token: tokenRef.current,
        });
        await renovar(token, u);
        await refrescarLegal();
      },
      usuario,
      versionDatos,
      sincronizando,
      ultimaSync,
      avisoSync,
      sincronizarAhora,
      /**
       * Entra con correo y contraseña. Si el correo aún no está confirmado
       * lanza un ErrorApi con `datos.pendiente` (llega un código al correo).
       */
      entrar: (email, password) => entrarCon("/auth/login", { email, password }),
      /**
       * Crea la cuenta y manda el código al correo. NO abre la sesión.
       * @param {{ politica: boolean, edad: boolean, sensibles: boolean }} acepta
       */
      registrarse: (nombre, email, password, acepta) =>
        llamar("/auth/registro", {
          metodo: "POST",
          cuerpo: { nombre, email, password, acepta },
        }),
      /** Confirma el correo con el código y abre la sesión. */
      verificarCorreo: (email, codigo) => entrarCon("/auth/verificar", { email, codigo }),
      /** Manda otro código: "verificar" (cuenta nueva) o "recuperar" (contraseña). */
      pedirCodigo: (email, proposito) =>
        llamar("/auth/codigo", { metodo: "POST", cuerpo: { email, proposito } }),
      /** Contraseña nueva con el código de "olvidé mi contraseña"; abre la sesión. */
      restablecer: (email, codigo, nueva) =>
        entrarCon("/auth/restablecer", { email, codigo, nueva }),
      /** Entra con Google. Devuelve false si la persona canceló. */
      async entrarConGoogle() {
        const idToken = await pedirTokenGoogle();
        if (!idToken) return false;
        try {
          await entrarCon("/auth/google", { idToken });
        } catch (e) {
          await cerrarGoogle(); // que la próxima vez deje elegir otra cuenta
          throw e;
        }
        return true;
      },
      /**
       * Cambia la contraseña. El servidor invalida los tokens viejos (los
       * otros dispositivos tendrán que volver a entrar) y devuelve uno nuevo.
       */
      async cambiarPassword(actual, nueva) {
        const { token, usuario: u } = await llamar("/auth/password", {
          metodo: "POST",
          token: tokenRef.current,
          cuerpo: { actual, nueva },
        });
        await renovar(token, u);
      },
      /** Cuenta de Google sin contraseña: le manda al correo el código para crearla. */
      pedirCodigoPassword: () =>
        llamar("/auth/codigo", {
          metodo: "POST",
          cuerpo: { email: usuario?.email, proposito: "recuperar" },
        }),
      /** Crea la contraseña con ese código (cierra las otras sesiones). */
      async crearPassword(codigo, nueva) {
        const { token, usuario: u } = await llamar("/auth/restablecer", {
          metodo: "POST",
          cuerpo: { email: usuario?.email, codigo, nueva },
        });
        await renovar(token, u);
      },
      /** Para borrar una cuenta sin contraseña: código al correo. */
      pedirCodigoBorrar: () =>
        llamar("/auth/cuenta", { metodo: "POST", token: tokenRef.current }),
      /**
       * Borra la cuenta y todos sus datos en la nube, y deja el dispositivo
       * limpio. No se puede deshacer.
       * @param {{ password?: string, codigo?: string }} confirmacion
       */
      async borrarCuenta(confirmacion) {
        await llamar("/auth/cuenta", {
          metodo: "DELETE",
          token: tokenRef.current,
          cuerpo: confirmacion,
        });
        await cerrarGoogle();
        await borrarDatosLocales();
        await olvidarSesion();
        await reprogramarAlarmas().catch(() => {});
        await cancelarRecordatoriosHabitos().catch(() => {});
        await cancelarOrganizar().catch(() => {});
        await cancelarRecordatoriosFijos().catch(() => {});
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
        await cerrarGoogle();
        await reprogramarAlarmas().catch(() => {});
        await cancelarRecordatoriosHabitos().catch(() => {});
        await cancelarOrganizar().catch(() => {});
        await cancelarRecordatoriosFijos().catch(() => {});
        await limpiarRacha();
        setVersionDatos((v) => v + 1);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      estado,
      usuario,
      versionDatos,
      sincronizando,
      ultimaSync,
      avisoSync,
      sincronizarAhora,
      olvidarSesion,
      activar,
      legal,
      necesitaAutorizacion,
      refrescarLegal,
      aplicarLegal,
    ],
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
