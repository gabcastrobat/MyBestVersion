import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { espacio, radio, tipo } from "../constants/tema";
import { fraseRacha, textoDias } from "../racha/calculo";
import { diaSemana } from "../utils/fechas";

const LETRAS = ["D", "L", "M", "M", "J", "V", "S"];

/**
 * Racha general en la pantalla Hoy: número, frase y los últimos 7 días.
 * Tocarla abre la pantalla Racha (recordatorios y widgets).
 *
 * @param {object|null} estado  de useRacha()
 * @param {Function} onPress
 */
export function TarjetaRacha({ estado, onPress }) {
  if (!estado) return null;
  const { racha, semana } = estado;
  const colorFuego = racha.hoyHecho ? colors.warning : colors.textMuted;

  return (
    <TouchableOpacity
      style={[styles.card, racha.enPeligro && styles.cardPeligro]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Racha de ${textoDias(racha.actual)}. ${fraseRacha(racha)}. Abrir`}
    >
      <View style={styles.izq}>
        <Ionicons name="flame" size={26} color={colorFuego} />
        <Text style={[styles.numero, racha.hoyHecho && { color: colors.warning }]}>
          {racha.actual}
        </Text>
      </View>

      <View style={styles.centro}>
        <Text style={styles.titulo}>
          {racha.actual === 1 ? "día seguido" : "días seguidos"}
        </Text>
        <Text
          style={[styles.frase, racha.enPeligro && { color: colors.warning }]}
          numberOfLines={1}
        >
          {fraseRacha(racha)}
        </Text>
        <View style={styles.semana}>
          {semana.map((d) => (
            <View key={d.fecha} style={styles.dia}>
              <View style={[styles.punto, d.activo && styles.puntoActivo]} />
              <Text style={styles.letra}>{LETRAS[diaSemana(d.fecha)]}</Text>
            </View>
          ))}
        </View>
      </View>

      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    marginBottom: espacio.md,
    borderWidth: 1,
    borderColor: "transparent",
  },
  cardPeligro: { borderColor: colors.warning + "66" },
  izq: { alignItems: "center", minWidth: 48 },
  numero: { fontSize: 24, fontWeight: "800", color: colors.text, marginTop: -2 },
  centro: { flex: 1, gap: 2 },
  titulo: { ...tipo.subtitulo, color: colors.text },
  frase: { ...tipo.pie, color: colors.textSecondary },
  semana: { flexDirection: "row", gap: 8, marginTop: 6 },
  dia: { alignItems: "center", gap: 2 },
  punto: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.input,
  },
  puntoActivo: { backgroundColor: colors.warning },
  letra: { fontSize: 9, color: colors.textMuted },
});
