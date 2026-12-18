import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { espacio, tipo } from "../constants/tema";

/**
 * Casilla para aceptar algo (política, edad, datos sensibles). Nunca viene
 * marcada de entrada: la autorización tiene que ser una acción de la persona
 * (art. 7 Decreto 1377: conducta inequívoca), no un "sí" por defecto.
 *
 * @param {boolean}   marcada
 * @param {Function}  onCambiar  - recibe el nuevo valor
 * @param {ReactNode} children   - el texto (puede traer enlaces)
 * @param {string}    etiqueta   - texto para el lector de pantalla
 */
export function Casilla({ marcada, onCambiar, children, etiqueta, deshabilitada }) {
  return (
    <TouchableOpacity
      style={styles.fila}
      onPress={() => onCambiar(!marcada)}
      disabled={deshabilitada}
      activeOpacity={0.7}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!marcada, disabled: !!deshabilitada }}
      accessibilityLabel={etiqueta}
    >
      <View style={[styles.caja, marcada && styles.cajaMarcada]}>
        {marcada ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
      </View>
      <View style={styles.texto}>
        {typeof children === "string" ? <Text style={styles.label}>{children}</Text> : children}
      </View>
    </TouchableOpacity>
  );
}

export const estiloCasilla = StyleSheet.create({
  label: { ...tipo.cuerpo, color: colors.textSecondary, lineHeight: 20 },
  enlace: { color: colors.accent, textDecorationLine: "underline" },
});

const styles = StyleSheet.create({
  fila: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: espacio.md,
    minHeight: 44,
    paddingVertical: espacio.sm,
  },
  caja: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  cajaMarcada: { backgroundColor: colors.accent, borderColor: colors.accent },
  texto: { flex: 1 },
  label: estiloCasilla.label,
});
