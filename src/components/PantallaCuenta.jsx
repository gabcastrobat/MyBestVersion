import { useState } from "react";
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
import { useSesion } from "../sync/sesion";
import { Boton } from "./Boton";
import { Campo } from "./Campo";

// Inicio de sesión / registro. Con la misma cuenta se ven los mismos datos
// en el celular y en la tablet.
export function PantallaCuenta() {
  const { entrar, registrarse } = useSesion();
  const [modo, setModo] = useState("entrar"); // entrar | registro
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const esRegistro = modo === "registro";

  async function enviar() {
    setError(null);
    if (!email.trim() || !password) return setError("Completa correo y contraseña.");
    if (esRegistro && password.length < 8) {
      return setError("La contraseña debe tener al menos 8 caracteres.");
    }
    setEnviando(true);
    try {
      if (esRegistro) await registrarse(nombre.trim(), email.trim(), password);
      else await entrar(email.trim(), password);
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  }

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
              {esRegistro
                ? "Crea tu cuenta para tener tus datos en todos tus dispositivos."
                : "Inicia sesión para ver tus datos en este dispositivo."}
            </Text>

            {esRegistro ? (
              <Campo
                label="Nombre"
                value={nombre}
                onChangeText={setNombre}
                placeholder="Cómo te llamas"
                autoComplete="name"
                textContentType="name"
              />
            ) : null}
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
            />
            <Campo
              label="Contraseña"
              value={password}
              onChangeText={setPassword}
              placeholder={esRegistro ? "Mínimo 8 caracteres" : "Tu contraseña"}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={esRegistro ? "new-password" : "current-password"}
              textContentType={esRegistro ? "newPassword" : "password"}
              onSubmitEditing={enviar}
            />

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            {enviando ? (
              <View style={styles.cargando}>
                <ActivityIndicator color={colors.text} />
                <Text style={styles.cargandoTexto}>
                  {esRegistro ? "Creando tu cuenta…" : "Entrando y bajando tus datos…"}
                </Text>
              </View>
            ) : (
              <Boton titulo={esRegistro ? "Crear cuenta" : "Iniciar sesión"} onPress={enviar} />
            )}

            <TouchableOpacity
              style={styles.cambiar}
              onPress={() => {
                setModo(esRegistro ? "entrar" : "registro");
                setError(null);
              }}
              disabled={enviando}
              accessibilityRole="button"
            >
              <Text style={styles.cambiarTexto}>
                {esRegistro ? "¿Ya tienes cuenta? Inicia sesión" : "¿No tienes cuenta? Créala aquí"}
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
  error: { color: colors.danger, fontSize: 14, marginBottom: 12 },
  cargando: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, marginBottom: 10 },
  cargandoTexto: { color: colors.textSecondary, fontSize: 15 },
  cambiar: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  cambiarTexto: { color: colors.textSecondary, fontSize: 14, textDecorationLine: "underline" },
});
