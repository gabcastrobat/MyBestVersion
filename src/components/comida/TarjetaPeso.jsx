import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../../constants/colors";
import { hoy, sumarDias } from "../../utils/fechas";

/**
 * Peso: último registro, cambio frente al primero de los últimos 30 días y
 * una mini gráfica de barras. Para registrar se escribe y se toca ✓.
 */
export function TarjetaPeso({ pesos, onRegistrar }) {
  const [valor, setValor] = useState("");
  const [error, setError] = useState("");
  const ultimos = pesos.slice(-14);
  const ultimo = pesos[pesos.length - 1];
  const hace30 = pesos.filter((p) => p.fecha >= sumarDias(hoy(), -30))[0];
  const cambio =
    ultimo && hace30 && hace30 !== ultimo ? ultimo.kg - hace30.kg : null;
  const min = Math.min(...ultimos.map((p) => p.kg));
  const max = Math.max(...ultimos.map((p) => p.kg));

  async function registrar() {
    setError("");
    try {
      await onRegistrar(valor.replace(",", "."));
      setValor("");
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Ionicons name="scale-outline" size={18} color={colors.text} />
        <Text style={styles.titulo}>Peso</Text>
        {ultimo ? <Text style={styles.ultimo}>{ultimo.kg} kg</Text> : null}
        {cambio !== null ? (
          <Text style={styles.cambio}>
            {cambio > 0 ? "+" : ""}
            {cambio.toFixed(1)} en 30 días
          </Text>
        ) : null}
      </View>

      {ultimos.length > 1 ? (
        <View
          style={styles.grafica}
          accessible
          accessibilityLabel={`Últimos ${ultimos.length} registros de peso`}
        >
          {ultimos.map((p) => {
            const alto =
              max === min ? 0.5 : 0.2 + ((p.kg - min) / (max - min)) * 0.8;
            return (
              <View
                key={p.fecha}
                style={[styles.barra, { height: `${alto * 100}%` }]}
              />
            );
          })}
        </View>
      ) : null}

      <View style={styles.fila}>
        <TextInput
          style={styles.input}
          value={valor}
          onChangeText={setValor}
          placeholder={
            ultimo ? `Hoy (ej: ${ultimo.kg})` : "Tu peso de hoy en kg"
          }
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          accessibilityLabel="Peso de hoy en kilogramos"
        />
        <TouchableOpacity
          style={styles.boton}
          onPress={registrar}
          disabled={!valor}
          accessibilityRole="button"
          accessibilityLabel="Guardar peso"
        >
          <Ionicons name="checkmark" size={20} color={colors.onPrimary} />
        </TouchableOpacity>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  titulo: { flex: 1, color: colors.text, fontWeight: "700", fontSize: 15 },
  ultimo: { color: colors.text, fontWeight: "700" },
  cambio: { color: colors.textSecondary, fontSize: 12 },
  grafica: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    height: 48,
    marginBottom: 10,
  },
  barra: { flex: 1, backgroundColor: colors.info + "88", borderRadius: 3 },
  fila: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.input,
    color: colors.text,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  boton: {
    width: 48,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { color: colors.danger, fontSize: 12, marginTop: 6 },
});
