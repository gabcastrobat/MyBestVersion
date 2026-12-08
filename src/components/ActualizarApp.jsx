// Botón "Buscar actualización": baja la última versión publicada con EAS Update
// (npm run app:update) y reinicia la app para aplicarla, sin instalar otro APK.
// Solo funciona en la app instalada (APK). En desarrollo y en la web se explica
// por qué no aplica.
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors.js";
import { espacio, radio, tipo } from "../constants/tema";

const disponible = Platform.OS !== "web" && !__DEV__ && Updates.isEnabled;

function fechaCorta(d) {
  if (!d) return null;
  try {
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function versionActual() {
  const v = Constants.expoConfig?.version ?? "";
  if (!disponible || Updates.isEmbeddedLaunch) return `Versión ${v} · la del APK`;
  const f = fechaCorta(Updates.createdAt);
  return `Versión ${v} · actualizada${f ? ` el ${f}` : ""}`;
}

/**
 * estado: inicial | buscando | descargando | lista | aldia | error
 */
export function ActualizarApp() {
  const { isUpdatePending } = Updates.useUpdates();
  const [estado, setEstado] = useState("inicial");
  const [error, setError] = useState("");
  // Si al abrir la app ya se bajó una versión nueva en segundo plano, solo falta reiniciar
  const lista = estado === "lista" || (disponible && isUpdatePending && estado !== "buscando");

  async function buscar() {
    if (!disponible) return;
    setError("");
    try {
      setEstado("buscando");
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        setEstado("aldia");
        return;
      }
      setEstado("descargando");
      const f = await Updates.fetchUpdateAsync();
      setEstado(f.isNew || f.isRollBackToEmbedded ? "lista" : "aldia");
    } catch (e) {
      setEstado("error");
      setError(e?.message ? String(e.message) : "Revisa tu conexión e intenta otra vez.");
    }
  }

  async function reiniciar() {
    try {
      await Updates.reloadAsync();
    } catch (e) {
      setEstado("error");
      setError(e?.message ? String(e.message) : "No se pudo reiniciar. Cierra y abre la app.");
    }
  }

  const ocupado = estado === "buscando" || estado === "descargando";
  let titulo = "Buscar actualización";
  let sub = versionActual();
  let icono = "cloud-download-outline";
  if (!disponible) {
    titulo = "Actualizaciones";
    sub =
      Platform.OS === "web"
        ? "En la web siempre tienes la última versión."
        : "Se activan en la app instalada (no en modo desarrollo).";
    icono = "information-circle-outline";
  } else if (lista) {
    titulo = "Reiniciar para actualizar";
    sub = "La versión nueva ya está descargada.";
    icono = "refresh";
  } else if (estado === "buscando") {
    sub = "Buscando…";
  } else if (estado === "descargando") {
    sub = "Descargando la versión nueva…";
  } else if (estado === "aldia") {
    sub = `Ya tienes la última. ${versionActual()}`;
    icono = "checkmark-circle-outline";
  } else if (estado === "error") {
    sub = `No se pudo: ${error}`;
    icono = "alert-circle-outline";
  }

  return (
    <TouchableOpacity
      style={styles.fila}
      onPress={lista ? reiniciar : buscar}
      disabled={!disponible || ocupado}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ disabled: !disponible || ocupado, busy: ocupado }}
      accessibilityLabel={`${titulo}. ${sub}`}
    >
      <View style={[styles.iconBox, lista && { backgroundColor: colors.accent }]}>
        {ocupado ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <Ionicons name={icono} size={22} color={lista ? colors.onAccent : estado === "error" ? colors.warning : colors.text} />
        )}
      </View>
      <View style={styles.info}>
        <Text style={styles.titulo}>{titulo}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, minHeight: 64 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radio.control + 2,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, gap: espacio.xs / 2 },
  titulo: { ...tipo.subtitulo, color: colors.text },
  sub: { ...tipo.pie, color: colors.textSecondary },
});
