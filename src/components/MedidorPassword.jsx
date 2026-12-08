import { StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/colors";
import { fuerzaPassword, MIN_PASSWORD } from "../utils/reglasPassword";

const COLOR = [colors.textMuted, colors.danger, colors.warning, colors.success, colors.success];

/**
 * Barra de fuerza bajo el campo de contraseña nueva, con la razón si no sirve.
 * @param {string} password
 * @param {{ email?: string, nombre?: string }} contexto
 */
export function MedidorPassword({ password, contexto }) {
  const { nivel, etiqueta, problema } = fuerzaPassword(password, contexto);
  const texto = !password
    ? `Mínimo ${MIN_PASSWORD} caracteres. Una frase de varias palabras funciona muy bien.`
    : problema ?? etiqueta;

  return (
    <View style={styles.caja}>
      <View
        style={styles.barras}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Fuerza de la contraseña: ${etiqueta || "vacía"}`}
        accessibilityValue={{ min: 0, max: 4, now: nivel }}
      >
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[styles.barra, { backgroundColor: i <= nivel ? COLOR[nivel] : colors.input }]}
          />
        ))}
      </View>
      <Text
        style={[styles.texto, problema ? { color: colors.danger } : null]}
        accessibilityLiveRegion="polite"
      >
        {texto}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { marginTop: -4, marginBottom: 12 },
  barras: { flexDirection: "row", gap: 6, marginBottom: 6 },
  barra: { flex: 1, height: 4, borderRadius: 2 },
  texto: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
});
