import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { titulo, xpParaSubir } from "../../juego/reglas";
import { BarraStat, COLORES_JUEGO, ICONO_ORO } from "./BarraStat";

const AVATAR = require("../../../assets/images/cuy/boxeando.jpg");

/**
 * Resumen del personaje para la pantalla Hoy: nivel, vida, XP y oro.
 * Un toque abre la pantalla completa (tienda, logros, historial).
 * `pie` (opcional) va dentro de la misma tarjeta, debajo (ej: el progreso
 * del día en Hoy): así nivel y avance del día se leen de un vistazo.
 */
export function TarjetaPersonaje({ personaje, pie }) {
  const router = useRouter();
  if (!personaje) return null;
  const { nivel, xp, hp, hpMax, oro, racha } = personaje;
  const vidaBaja = hp <= hpMax * 0.3;

  return (
    <TouchableOpacity
      style={[styles.card, vidaBaja && styles.cardPeligro]}
      onPress={() => router.push("/personaje")}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`Nivel ${nivel}, ${titulo(nivel)}. Vida ${hp} de ${hpMax}. ${oro} de oro. Abrir personaje`}
    >
      <View style={styles.top}>
        <View>
          <Image source={AVATAR} style={styles.avatar} contentFit="cover" />
          <View style={styles.nivel}>
            <Text style={styles.nivelTexto}>{nivel}</Text>
          </View>
        </View>
        <View style={styles.info}>
          <View style={styles.tituloFila}>
            <Text style={styles.titulo}>{titulo(nivel)}</Text>
            {racha > 1 ? <Text style={styles.racha}>🔥 {racha}</Text> : null}
            <View style={styles.oro}>
              <Ionicons name={ICONO_ORO} size={13} color={COLORES_JUEGO.oro} />
              <Text style={styles.oroTexto}>{oro}</Text>
            </View>
          </View>
          <BarraStat
            compacta
            icono="heart"
            etiqueta="Vida"
            valor={hp}
            max={hpMax}
            color={COLORES_JUEGO.hp}
          />
          <BarraStat
            compacta
            icono="star"
            etiqueta="XP"
            valor={xp}
            max={xpParaSubir(nivel)}
            color={COLORES_JUEGO.xp}
          />
        </View>
      </View>
      {vidaBaja ? (
        <Text style={styles.aviso}>
          Vida baja: cumple tus hábitos de hoy o compra una poción en la tienda.
        </Text>
      ) : null}
      {pie ? <View style={styles.pie}>{pie}</View> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardPeligro: { borderColor: COLORES_JUEGO.hp + "88" },
  top: { flexDirection: "row", gap: 12, alignItems: "center" },
  avatar: { width: 56, height: 56, borderRadius: 14 },
  nivel: {
    position: "absolute",
    bottom: -6,
    right: -6,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: COLORES_JUEGO.nivel,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.card,
  },
  nivelTexto: { color: "#111", fontSize: 11, fontWeight: "800" },
  info: { flex: 1 },
  tituloFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  titulo: { flex: 1, color: colors.text, fontWeight: "700", fontSize: 15 },
  racha: { color: colors.warning, fontSize: 12, fontWeight: "600" },
  oro: { flexDirection: "row", alignItems: "center", gap: 3 },
  oroTexto: { color: COLORES_JUEGO.oro, fontWeight: "700", fontSize: 13 },
  aviso: { color: COLORES_JUEGO.hp, fontSize: 12, marginTop: 8 },
  pie: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
