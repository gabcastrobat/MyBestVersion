import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { pesos } from "../../billetera/calculo";
import { colors } from "../../constants/colors";
import { espacio, radio } from "../../constants/tema";

/**
 * "Sale de": Disponible o uno de los bolsillos (con lo que tiene cada uno).
 * Sin bolsillos no muestra nada: todo sale del disponible.
 *
 * @param {string|null} valor      bolsilloId elegido (null = disponible)
 * @param {Function}    onCambiar  recibe el bolsilloId o null
 * @param {Array<{id, nombre, icono, color, saldo}>} bolsillos
 */
export function SelectorOrigen({ valor, onCambiar, bolsillos }) {
  if (!bolsillos.length) return null;
  const opciones = [
    { id: null, nombre: "Disponible", icono: "wallet-outline", color: colors.text, saldo: null },
    ...bolsillos,
  ];
  return (
    <>
      <Text style={styles.label}>Sale de</Text>
      <View style={styles.fila}>
        {opciones.map((o) => {
          const activo = valor === o.id;
          return (
            <TouchableOpacity
              key={o.id ?? "disponible"}
              style={[styles.chip, activo && { backgroundColor: o.color + "33", borderColor: o.color }]}
              onPress={() => onCambiar(o.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: activo }}
              accessibilityLabel={o.saldo == null ? o.nombre : `${o.nombre}, tiene ${pesos(o.saldo)}`}
            >
              <Ionicons name={o.icono} size={14} color={activo ? o.color : colors.textMuted} />
              <Text style={[styles.texto, activo && { color: o.color }]}>
                {o.nombre}
                {o.saldo == null ? "" : ` · ${pesos(o.saldo)}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.sm, marginTop: espacio.xs },
  fila: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.md },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: espacio.md,
    borderRadius: radio.control,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: "transparent",
  },
  texto: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
});
