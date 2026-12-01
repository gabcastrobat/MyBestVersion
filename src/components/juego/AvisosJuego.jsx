import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../constants/colors";
import { escucharJuego } from "../../storage/juego";

// Avisos flotantes del juego: "+9 XP · +2 oro", subida de nivel, logros,
// daño y desmayo. Va una sola vez en el layout principal y escucha los
// eventos de storage/juego.js. Se muestran en cola, uno detrás de otro.

function aTarjetas(e) {
  const salida = [];
  if (e.tipo === "ganancia") {
    if (e.xp > 0 || e.oro > 0) {
      salida.push({
        icono: e.critico ? "flash" : "star",
        color: e.critico ? colors.oro : colors.xp,
        titulo: e.critico ? "¡Golpe crítico!" : e.texto ?? "¡Bien hecho!",
        texto: `+${e.xp} XP · +${Math.round(e.oro * 10) / 10} oro`,
        corto: true,
      });
    }
    if (e.subioNivel) {
      salida.push({
        icono: "arrow-up-circle",
        color: colors.success,
        titulo: `¡Subiste al nivel ${e.subioNivel}!`,
        texto: "Tu salud se llenó. El cuy está orgulloso.",
        vibrar: true,
      });
    }
    for (const l of e.logros ?? []) {
      salida.push({ icono: "trophy", color: colors.oro, titulo: `Logro: ${l.titulo}`, texto: l.desc, vibrar: true });
    }
  } else if (e.tipo === "danio") {
    salida.push({
      icono: "heart-dislike",
      color: colors.salud,
      titulo: `-${e.danio} de salud`,
      texto: `Quedaron pendientes: ${e.habitos.slice(0, 3).join(", ")}${e.habitos.length > 3 ? "…" : ""}`,
    });
  } else if (e.tipo === "protegido") {
    salida.push({
      icono: "shield-checkmark",
      color: colors.info,
      titulo: "Tu protector te cuidó",
      texto: `Absorbió ${e.danio} de daño de ayer.`,
    });
  } else if (e.tipo === "desmayo") {
    salida.push({
      icono: "bed",
      color: colors.salud,
      titulo: "El cuy se desmayó",
      texto: `Bajaste al nivel ${e.nivel} y perdiste tu oro. ¡A levantarse!`,
      vibrar: true,
    });
  }
  return salida;
}

export function AvisosJuego() {
  const insets = useSafeAreaInsets();
  const cola = useRef([]);
  const [actual, setActual] = useState(null);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(
    () =>
      escucharJuego((e) => {
        cola.current.push(...aTarjetas(e));
        setActual((a) => a ?? cola.current.shift() ?? null);
      }),
    [],
  );

  useEffect(() => {
    if (!actual) return;
    if (actual.vibrar) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    anim.setValue(0);
    const animacion = Animated.sequence([
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 7 }),
      Animated.delay(actual.corto ? 1400 : 2600),
      Animated.timing(anim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]);
    animacion.start(() => setActual(cola.current.shift() ?? null));
    return () => animacion.stop();
  }, [actual, anim]);

  if (!actual) return null;
  return (
    <View pointerEvents="none" style={[styles.capa, { top: insets.top + 8 }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          { borderColor: actual.color + "66" },
          {
            opacity: anim,
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }],
          },
        ]}
      >
        <View style={[styles.icono, { backgroundColor: actual.color + "22" }]}>
          <Ionicons name={actual.icono} size={20} color={actual.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo} numberOfLines={1}>
            {actual.titulo}
          </Text>
          <Text style={styles.texto} numberOfLines={2}>
            {actual.texto}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  capa: { position: "absolute", left: 12, right: 12, zIndex: 100, elevation: 100 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#202020",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  icono: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  titulo: { color: colors.text, fontWeight: "700", fontSize: 14 },
  texto: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
});
