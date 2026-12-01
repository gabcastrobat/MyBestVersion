import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";

const AZUL = "#44ccff";

/**
 * Agua del día en vasos. Tocar un vaso vacío suma uno; el botón − quita uno.
 */
export function TarjetaAgua({ aguaMl, metaMl, vasoMl, onSumar }) {
  const vasosMeta = Math.max(1, Math.round(metaMl / vasoMl));
  const llenos = Math.floor(aguaMl / vasoMl);
  const cumplida = aguaMl >= metaMl;

  function sumar(ml) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSumar(ml);
  }

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Ionicons name="water" size={18} color={AZUL} />
        <Text style={styles.titulo}>Agua</Text>
        <Text style={[styles.cantidad, cumplida && { color: AZUL }]}>
          {(aguaMl / 1000).toLocaleString("es-CO", {
            maximumFractionDigits: 2,
          })}{" "}
          / {metaMl / 1000} L
        </Text>
      </View>
      <View style={styles.vasos}>
        {Array.from({ length: Math.max(vasosMeta, llenos) }, (_, i) => {
          const lleno = i < llenos;
          return (
            <TouchableOpacity
              key={i}
              onPress={() => sumar(lleno ? -vasoMl : vasoMl)}
              style={[styles.vaso, lleno && styles.vasoLleno]}
              accessibilityRole="button"
              accessibilityLabel={
                lleno
                  ? `Quitar un vaso (${vasoMl} ml)`
                  : `Sumar un vaso (${vasoMl} ml)`
              }
            >
              <Ionicons
                name={lleno ? "water" : "water-outline"}
                size={18}
                color={lleno ? AZUL : colors.textMuted}
              />
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          onPress={() => sumar(vasoMl)}
          style={[styles.vaso, styles.mas]}
          accessibilityRole="button"
          accessibilityLabel={`Sumar un vaso de ${vasoMl} ml`}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>
      <Text style={styles.nota}>
        {cumplida
          ? "¡Meta de agua cumplida! 💧"
          : `Un vaso = ${vasoMl} ml. Toca un vaso lleno para quitarlo.`}
      </Text>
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
  cantidad: { color: colors.textSecondary, fontWeight: "600" },
  vasos: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  vaso: {
    width: 40,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  vasoLleno: { backgroundColor: AZUL + "22" },
  mas: { backgroundColor: colors.border },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 8 },
});
