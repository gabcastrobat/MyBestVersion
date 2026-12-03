import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";

const pesos = (n) => `$${Math.round(n).toLocaleString("es-CO")}`;

/**
 * Avance del mes contra el presupuesto. Sin presupuesto, invita a ponerlo.
 *
 * @param {number}      gastado      total del mes que se está viendo
 * @param {number|null} presupuesto  mensual, o null
 * @param {number|null} diasRestantes  días que quedan del mes contando hoy
 *                                      (null si no es el mes actual)
 * @param {Function}    onEditar
 */
export function PresupuestoMes({ gastado, presupuesto, diasRestantes, onEditar }) {
  if (!presupuesto) {
    return (
      <TouchableOpacity
        style={[styles.card, styles.vacio]}
        onPress={onEditar}
        accessibilityRole="button"
      >
        <Ionicons name="flag-outline" size={18} color={colors.textSecondary} />
        <Text style={styles.vacioTexto}>Define un presupuesto mensual</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    );
  }

  const fraccion = gastado / presupuesto;
  const color =
    fraccion > 1 ? colors.danger : fraccion >= 0.8 ? colors.warning : colors.success;
  const quedan = presupuesto - gastado;

  let detalle;
  if (quedan < 0) detalle = `Te pasaste por ${pesos(-quedan)}`;
  else if (diasRestantes)
    detalle = `Quedan ${pesos(quedan)} · unos ${pesos(quedan / diasRestantes)} por día`;
  else detalle = `Sobraron ${pesos(quedan)}`;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onEditar}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Presupuesto: ${pesos(gastado)} de ${pesos(presupuesto)}. ${detalle}. Cambiar`}
    >
      <View style={styles.fila}>
        <Text style={styles.titulo}>Presupuesto</Text>
        <Text style={styles.cifra}>
          {pesos(gastado)} <Text style={styles.de}>de {pesos(presupuesto)}</Text>
        </Text>
      </View>
      <View style={styles.pista}>
        <View
          style={[
            styles.relleno,
            { width: `${Math.min(100, fraccion * 100)}%`, backgroundColor: color },
          ]}
        />
      </View>
      <Text style={[styles.detalle, quedan < 0 && { color: colors.danger }]}>{detalle}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.lg,
  },
  vacio: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.input,
    backgroundColor: "transparent",
  },
  vacioTexto: { ...tipo.cuerpo, color: colors.textSecondary, flex: 1 },
  fila: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  titulo: { ...tipo.etiqueta, color: colors.textSecondary, textTransform: "uppercase" },
  cifra: { ...tipo.subtitulo, color: colors.text },
  de: { ...tipo.pie, color: colors.textSecondary },
  pista: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.input,
    overflow: "hidden",
    marginTop: espacio.md,
  },
  relleno: { height: "100%", borderRadius: 4 },
  detalle: { ...tipo.pie, color: colors.textSecondary, marginTop: espacio.sm },
});
