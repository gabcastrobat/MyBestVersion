import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../constants/colors";

// Colores del juego, los mismos de Habitica para que se reconozcan:
// rojo = vida, amarillo = experiencia, dorado = oro.
export const COLORES_JUEGO = {
  hp: "#ff5c6c",
  xp: "#ffc94a",
  oro: "#f7b500",
  nivel: colors.accent,
};

// Icono del oro en toda la app
export const ICONO_ORO = "cash";

/**
 * Barra de vida o de experiencia con su número.
 * @param {string} icono   - Ionicons
 * @param {string} etiqueta - "Vida", "XP"
 * @param {number} valor
 * @param {number} max
 * @param {string} color
 * @param {boolean} compacta - versión delgada para la tarjeta de Hoy
 */
export function BarraStat({
  icono,
  etiqueta,
  valor,
  max,
  color,
  compacta = false,
}) {
  const pct = max > 0 ? Math.min(1, Math.max(0, valor / max)) : 0;
  return (
    <View
      style={compacta ? styles.boxCompacta : styles.box}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta}
      accessibilityValue={{ min: 0, max, now: Math.round(valor) }}
    >
      <View style={styles.fila}>
        <Ionicons name={icono} size={compacta ? 12 : 14} color={color} />
        <Text style={[styles.etiqueta, compacta && styles.chico]}>
          {etiqueta}
        </Text>
        <Text style={[styles.numero, compacta && styles.chico]}>
          {Math.round(valor)}/{max}
        </Text>
      </View>
      <View style={[styles.barra, compacta && styles.barraCompacta]}>
        <View
          style={[
            styles.relleno,
            { width: `${pct * 100}%`, backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginBottom: 10 },
  boxCompacta: { marginBottom: 6 },
  fila: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  etiqueta: { flex: 1, color: colors.textSecondary, fontSize: 13 },
  numero: { color: colors.text, fontSize: 13, fontWeight: "600" },
  chico: { fontSize: 11 },
  barra: {
    height: 8,
    backgroundColor: colors.input,
    borderRadius: 4,
    overflow: "hidden",
  },
  barraCompacta: { height: 5 },
  relleno: { height: "100%", borderRadius: 4 },
});
