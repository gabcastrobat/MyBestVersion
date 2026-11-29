import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { useSesion } from "../sync/sesion";

// Bloque "Cuenta" del perfil: con qué cuenta estás, sincronizar y salir.
export function SeccionCuenta() {
  const { usuario, sincronizando, ultimaSync, sincronizarAhora, salir } = useSesion();
  const [aviso, setAviso] = useState(null);

  async function sincronizar() {
    setAviso(null);
    const r = await sincronizarAhora();
    if (!r.ok) setAviso(r.error?.message ?? "No se pudo sincronizar.");
  }

  function confirmarSalir() {
    Alert.alert(
      "Cerrar sesión",
      "Tus datos quedan guardados en tu cuenta y se borran de este dispositivo. Vuelven al iniciar sesión.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Cerrar sesión", style: "destructive", onPress: () => cerrar(false) },
      ],
    );
  }

  async function cerrar(forzar) {
    try {
      await salir({ forzar });
    } catch (e) {
      Alert.alert("Cambios sin subir", e.message, [
        { text: "Cancelar", style: "cancel" },
        { text: "Cerrar y perderlos", style: "destructive", onPress: () => cerrar(true) },
      ]);
    }
  }

  const estado = sincronizando
    ? "Sincronizando…"
    : ultimaSync
      ? `Sincronizado a las ${ultimaSync.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
      : "Aún no se sincroniza en esta sesión";

  return (
    <View style={styles.card}>
      <Text style={styles.titulo}>Cuenta</Text>
      <Text style={styles.email}>{usuario?.email}</Text>
      <View style={styles.fila}>
        {sincronizando ? (
          <ActivityIndicator size="small" color={colors.textSecondary} />
        ) : (
          <Ionicons name="cloud-done-outline" size={16} color={colors.textSecondary} />
        )}
        <Text style={styles.estado}>{estado}</Text>
      </View>
      {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}

      <TouchableOpacity
        style={styles.boton}
        onPress={sincronizar}
        disabled={sincronizando}
        accessibilityRole="button"
      >
        <Ionicons name="sync-outline" size={18} color={colors.text} />
        <Text style={styles.botonTexto}>Sincronizar ahora</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.boton} onPress={confirmarSalir} accessibilityRole="button">
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={[styles.botonTexto, { color: colors.danger }]}>Cerrar sesión</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginTop: 20 },
  titulo: { color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 4 },
  email: { color: colors.textSecondary, fontSize: 14, marginBottom: 10 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  estado: { color: colors.textSecondary, fontSize: 13 },
  aviso: { color: colors.warning, fontSize: 13, marginBottom: 8 },
  boton: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
  botonTexto: { color: colors.text, fontSize: 15, fontWeight: "500" },
});
