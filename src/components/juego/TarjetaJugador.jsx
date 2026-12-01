import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { SALUD_MAX, tituloDeNivel, xpParaSubir } from "../../juego/reglas";

/** Barra horizontal con icono, etiqueta y valor (salud, XP...). */
export function Barra({ icono, color, actual, maximo, etiqueta, alto = 8 }) {
  const pct = maximo > 0 ? Math.max(0, Math.min(1, actual / maximo)) : 0;
  return (
    <View style={styles.barraFila}>
      <Ionicons name={icono} size={14} color={color} />
      <View
        style={[styles.barraFondo, { height: alto }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={etiqueta}
        accessibilityValue={{ min: 0, max: maximo, now: Math.round(actual) }}
      >
        <View style={[styles.barraRelleno, { width: `${pct * 100}%`, backgroundColor: color }]} />
      </View>
      <Text style={styles.barraTexto}>
        {Math.floor(actual)}/{maximo}
      </Text>
    </View>
  );
}

/**
 * Resumen del jugador: nivel, salud, XP y oro.
 * @param {Object}   juego   - estado de storage/juego.js
 * @param {Function} onPress - si viene, la tarjeta es un botón (ej: ir a Aventura)
 * @param {boolean}  compacta
 */
export function TarjetaJugador({ juego, onPress, compacta = false }) {
  if (!juego) return null;
  const meta = xpParaSubir(juego.nivel);
  const Contenedor = onPress ? TouchableOpacity : View;

  return (
    <Contenedor
      style={[styles.card, compacta && styles.cardCompacta]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={
        onPress
          ? `Nivel ${juego.nivel}, ${Math.floor(juego.oro)} de oro. Abrir Aventura`
          : undefined
      }
    >
      <View style={styles.cabecera}>
        <View style={styles.nivel}>
          <Text style={styles.nivelNum}>{juego.nivel}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo}>
            Nivel {juego.nivel} · {tituloDeNivel(juego.nivel)}
          </Text>
          {juego.descanso ? (
            <Text style={styles.descanso}>Modo descanso activo</Text>
          ) : null}
        </View>
        <View style={styles.oro}>
          <Ionicons name="cash" size={14} color={colors.oro} />
          <Text style={styles.oroTexto}>{Math.floor(juego.oro)}</Text>
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
      </View>
      <Barra icono="heart" color={colors.salud} actual={juego.salud} maximo={SALUD_MAX} etiqueta="Salud" />
      <Barra icono="star" color={colors.xp} actual={juego.xp} maximo={meta} etiqueta="Experiencia" />
    </Contenedor>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 8, marginBottom: 16 },
  cardCompacta: { padding: 12, gap: 6 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  nivel: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.xp + "33",
    alignItems: "center",
    justifyContent: "center",
  },
  nivelNum: { color: colors.xp, fontWeight: "800", fontSize: 16 },
  titulo: { color: colors.text, fontWeight: "700", fontSize: 14 },
  descanso: { color: colors.info, fontSize: 12, marginTop: 1 },
  oro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.oro + "22",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  oroTexto: { color: colors.oro, fontWeight: "700", fontSize: 13 },
  barraFila: { flexDirection: "row", alignItems: "center", gap: 8 },
  barraFondo: { flex: 1, backgroundColor: colors.input, borderRadius: 4, overflow: "hidden" },
  barraRelleno: { height: "100%", borderRadius: 4 },
  barraTexto: { color: colors.textSecondary, fontSize: 11, minWidth: 54, textAlign: "right" },
});
