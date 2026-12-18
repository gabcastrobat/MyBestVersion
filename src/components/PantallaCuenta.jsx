import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../constants/colors";
import { googleDisponible } from "../sync/google";
import { useSesion } from "../sync/sesion";
import { abrirPolitica } from "../utils/abrirPolitica";
import { problemaPassword } from "../utils/reglasPassword";
import { Boton } from "./Boton";
import { Campo } from "./Campo";
import { Casilla, estiloCasilla } from "./Casilla";
import { MedidorPassword } from "./MedidorPassword";

// Inicio de sesión / registro. Con la misma cuenta se ven los mismos datos
// en el celular y en la tablet.
//
// Pasos:
//   entrar       correo + contraseña (o Google)
//   registro     nombre + correo + contraseña nueva → llega un código
//   codigo       confirmar el correo con el código → entra
//   recuperar    "olvidé mi contraseña": pide el correo → llega un código
//   restablecer  código + contraseña nueva → entra
const TEXTOS = {
  entrar: {
    sub: "Inicia sesión para ver tus datos en este dispositivo.",
    boton: "Iniciar sesión",
    cargando: "Entrando y bajando tus datos…",
  },
  registro: {
    sub: "Crea tu cuenta para tener tus datos en todos tus dispositivos.",
    boton: "Crear cuenta",
    cargando: "Creando tu cuenta…",
  },
  codigo: { sub: "", boton: "Confirmar y entrar", cargando: "Entrando…" },
  recuperar: {
    sub: "Escribe tu correo y te mandamos un código para crear una contraseña nueva.",
    boton: "Enviarme el código",
    cargando: "Enviando…",
  },
  restablecer: { sub: "", boton: "Guardar y entrar", cargando: "Guardando…" },
};

export function PantallaCuenta() {
  const { entrar, registrarse, verificarCorreo, pedirCodigo, restablecer, entrarConGoogle } =
    useSesion();
  const [modo, setModo] = useState("entrar");
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  // Segundos para poder pedir otro código
  const [espera, setEspera] = useState(0);
  // Autorización de datos al registrarse (Ley 1581): sin marcar de entrada
  const [aceptaPolitica, setAceptaPolitica] = useState(false);
  const [aceptaEdad, setAceptaEdad] = useState(false);
  const [aceptaSensibles, setAceptaSensibles] = useState(false);
  const conGoogle = googleDisponible();
  const t = TEXTOS[modo];
  const contexto = { email, nombre };

  useEffect(() => {
    if (espera <= 0) return;
    const id = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [espera]);

  function ir(nuevo) {
    setModo(nuevo);
    setError(null);
    setCodigo("");
    if (nuevo !== "entrar") setPassword("");
  }

  /** Corre una acción con el indicador de carga; los errores van a pantalla. */
  async function hacer(accion) {
    setError(null);
    setEnviando(true);
    try {
      await accion();
    } catch (e) {
      // El correo existe pero no está confirmado: ya va un código en camino
      if (e?.datos?.pendiente) {
        if (e.datos.email) setEmail(e.datos.email);
        ir("codigo");
        setEspera(60);
      }
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  }

  function enviar() {
    const correo = email.trim();
    if (modo === "entrar") {
      if (!correo || !password) return setError("Completa correo y contraseña.");
      return hacer(() => entrar(correo, password));
    }
    if (modo === "registro") {
      if (!correo || !password) return setError("Completa correo y contraseña.");
      const problema = problemaPassword(password, contexto);
      if (problema) return setError(problema);
      if (!aceptaPolitica || !aceptaEdad) {
        return setError("Acepta la Política de Tratamiento de Datos y confirma tu edad.");
      }
      return hacer(async () => {
        const r = await registrarse(nombre.trim(), correo, password, {
          politica: aceptaPolitica,
          edad: aceptaEdad,
          sensibles: aceptaSensibles,
        });
        setEmail(r.email ?? correo);
        ir("codigo");
        setEspera(60);
      });
    }
    if (modo === "codigo") {
      if (codigo.length !== 6) return setError("Escribe los 6 números del código.");
      return hacer(() => verificarCorreo(correo, codigo));
    }
    if (modo === "recuperar") {
      if (!correo) return setError("Escribe tu correo.");
      return hacer(async () => {
        await pedirCodigo(correo, "recuperar");
        ir("restablecer");
        setEspera(60);
      });
    }
    if (modo === "restablecer") {
      if (codigo.length !== 6) return setError("Escribe los 6 números del código.");
      const problema = problemaPassword(password, contexto);
      if (problema) return setError(problema);
      return hacer(() => restablecer(correo, codigo, password));
    }
  }

  function reenviar() {
    hacer(async () => {
      await pedirCodigo(email.trim(), modo === "codigo" ? "verificar" : "recuperar");
      setEspera(60);
    });
  }

  function google() {
    hacer(() => entrarConGoogle());
  }

  const conCodigo = modo === "codigo" || modo === "restablecer";
  const passwordNueva = modo === "registro" || modo === "restablecer";

  return (
    <SafeAreaView style={styles.fondo}>
      <KeyboardAvoidingView
        style={styles.fondo}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.centro} keyboardShouldPersistTaps="handled">
          {/* Ancho máximo: en la tablet el formulario no se estira de lado a lado */}
          <View style={styles.caja}>
            <Text style={styles.titulo}>MyBestVersion</Text>
            <Text style={styles.subtitulo}>
              {conCodigo ? (
                <>
                  Te mandamos un código de 6 números a{" "}
                  <Text style={styles.correo}>{email.trim()}</Text>. Revisa también la carpeta
                  de spam.
                </>
              ) : (
                t.sub
              )}
            </Text>

            {modo === "registro" ? (
              <Campo
                label="Nombre"
                value={nombre}
                onChangeText={setNombre}
                placeholder="Cómo te llamas"
                autoComplete="name"
                textContentType="name"
              />
            ) : null}

            {!conCodigo ? (
              <Campo
                label="Correo"
                value={email}
                onChangeText={setEmail}
                placeholder="tu@correo.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                onSubmitEditing={modo === "recuperar" ? enviar : undefined}
              />
            ) : (
              <Campo
                label="Código"
                value={codigo}
                onChangeText={(v) => setCodigo(v.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                style={styles.codigo}
                onSubmitEditing={modo === "codigo" ? enviar : undefined}
              />
            )}

            {modo !== "codigo" && modo !== "recuperar" ? (
              <Campo
                label={modo === "restablecer" ? "Contraseña nueva" : "Contraseña"}
                value={password}
                onChangeText={setPassword}
                placeholder={passwordNueva ? "Una frase que solo tú sepas" : "Tu contraseña"}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={passwordNueva ? "new-password" : "current-password"}
                textContentType={passwordNueva ? "newPassword" : "password"}
                onSubmitEditing={enviar}
              />
            ) : null}
            {passwordNueva ? <MedidorPassword password={password} contexto={contexto} /> : null}

            {modo === "registro" ? (
              <View style={styles.legal}>
                <Casilla
                  marcada={aceptaPolitica}
                  onCambiar={setAceptaPolitica}
                  etiqueta="Leí y acepto la Política de Tratamiento de Datos Personales"
                >
                  <Text style={estiloCasilla.label}>
                    Leí y acepto la{" "}
                    <Text
                      style={estiloCasilla.enlace}
                      onPress={() => abrirPolitica()}
                      accessibilityRole="link"
                    >
                      Política de Tratamiento de Datos
                    </Text>
                    , incluido guardarlos en servidores fuera de Colombia.
                  </Text>
                </Casilla>
                <Casilla marcada={aceptaEdad} onCambiar={setAceptaEdad} etiqueta="Tengo 18 años o más">
                  Tengo 18 años o más.
                </Casilla>
                <Casilla
                  marcada={aceptaSensibles}
                  onCambiar={setAceptaSensibles}
                  etiqueta="Opcional: autorizo mis datos sensibles de salud y diario"
                >
                  <Text style={estiloCasilla.label}>
                    <Text style={styles.opcional}>Opcional: </Text>
                    autorizo mis datos sensibles (comidas, peso, ánimo del diario, fotos de mi cara
                    para la IA). Sin esto la app funciona igual, pero Comida y Bitácoras quedan solo
                    en el teléfono.
                  </Text>
                </Casilla>
              </View>
            ) : null}

            {modo === "entrar" ? (
              <TouchableOpacity
                style={styles.olvide}
                onPress={() => ir("recuperar")}
                disabled={enviando}
                accessibilityRole="button"
              >
                <Text style={styles.enlace}>¿Olvidaste tu contraseña?</Text>
              </TouchableOpacity>
            ) : null}

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            {enviando ? (
              <View style={styles.cargando}>
                <ActivityIndicator color={colors.text} />
                <Text style={styles.cargandoTexto}>{t.cargando}</Text>
              </View>
            ) : (
              <Boton titulo={t.boton} onPress={enviar} />
            )}

            {conCodigo ? (
              <TouchableOpacity
                style={styles.cambiar}
                onPress={reenviar}
                disabled={enviando || espera > 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: enviando || espera > 0 }}
              >
                <Text style={[styles.enlace, espera > 0 && { color: colors.textMuted }]}>
                  {espera > 0 ? `Reenviar código en ${espera} s` : "Reenviar código"}
                </Text>
              </TouchableOpacity>
            ) : null}

            {(modo === "entrar" || modo === "registro") && conGoogle ? (
              <>
                <View style={styles.separador}>
                  <View style={styles.linea} />
                  <Text style={styles.o}>o</Text>
                  <View style={styles.linea} />
                </View>
                <TouchableOpacity
                  style={styles.google}
                  onPress={google}
                  disabled={enviando}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <Ionicons name="logo-google" size={18} color={colors.text} />
                  <Text style={styles.googleTexto}>Continuar con Google</Text>
                </TouchableOpacity>
              </>
            ) : null}

            <TouchableOpacity
              style={styles.cambiar}
              onPress={() =>
                ir(modo === "entrar" ? "registro" : modo === "codigo" ? "registro" : "entrar")
              }
              disabled={enviando}
              accessibilityRole="button"
            >
              <Text style={styles.enlace}>
                {modo === "entrar"
                  ? "¿No tienes cuenta? Créala aquí"
                  : modo === "registro"
                    ? "¿Ya tienes cuenta? Inicia sesión"
                    : modo === "codigo"
                      ? "Usar otro correo"
                      : "Volver a iniciar sesión"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: colors.background },
  centro: { flexGrow: 1, justifyContent: "center", padding: 24 },
  caja: { width: "100%", maxWidth: 440, alignSelf: "center" },
  titulo: { color: colors.text, fontSize: 30, fontWeight: "700", marginBottom: 8 },
  subtitulo: { color: colors.textSecondary, fontSize: 15, marginBottom: 20, lineHeight: 21 },
  correo: { color: colors.text, fontWeight: "600" },
  codigo: { fontSize: 24, letterSpacing: 8, textAlign: "center" },
  error: { color: colors.danger, fontSize: 14, marginBottom: 12 },
  cargando: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, marginBottom: 10 },
  cargandoTexto: { color: colors.textSecondary, fontSize: 15 },
  olvide: { minHeight: 44, justifyContent: "center", alignSelf: "flex-end", marginTop: -6 },
  cambiar: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  enlace: { color: colors.textSecondary, fontSize: 14, textDecorationLine: "underline" },
  separador: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 8 },
  linea: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.textMuted },
  o: { color: colors.textMuted, fontSize: 13 },
  google: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.textMuted,
    marginTop: 8,
    marginBottom: 4,
  },
  googleTexto: { color: colors.text, fontSize: 15, fontWeight: "600" },
  legal: { marginBottom: 12 },
  opcional: { color: colors.text, fontWeight: "600" },
});
