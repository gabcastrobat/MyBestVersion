import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";

/**
 * Fila de opciones (elige una). Se lee como grupo de radio en TalkBack.
 *
 * @param {{ valor: string, texto: string, icono?: string }[]} opciones
 * @param {string}   valor     - la opción elegida
 * @param {Function} onCambiar - recibe el `valor` tocado
 * @param {string}   color     - color de la opción activa
 */
export function Chips({ opciones, valor, onCambiar, color = colors.success }) {
  return (
    <View style={styles.fila} accessibilityRole="radiogroup">
      {opciones.map((o) => {
        const activa = o.valor === valor;
        return (
          <TouchableOpacity
            key={o.valor}
            style={[
              styles.chip,
              activa && { backgroundColor: color + "26", borderColor: color },
            ]}
            onPress={() => onCambiar(o.valor)}
            accessibilityRole="radio"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={o.texto}
          >
            {o.icono ? (
              <Ionicons
                name={o.icono}
                size={15}
                color={activa ? color : colors.textMuted}
              />
            ) : null}
            <Text style={[styles.texto, activa && { color }]}>{o.texto}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.input,
  },
  texto: { color: colors.textSecondary, fontSize: 13, fontWeight: "500" },
});
