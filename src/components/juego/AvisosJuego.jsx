import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../constants/colors";
import { escucharJuego } from "../../storage/personaje";
import { COLORES_JUEGO, ICONO_ORO } from "./BarraStat";

// Aviso flotante de toda la app: "+10 XP · +5 oro", "¡Subiste a nivel 4!",
// "Logro: Primer paso". Va una sola vez en el layout, encima de las pestañas.
// pointerEvents="none": nunca tapa un toque.

const DURACION = 2200;

function textoDe(efecto, personaje) {
  if (efecto.murio) {
    return {
      icono: "skull-outline",
      color: COLORES_JUEGO.hp,
      titulo: "Te quedaste sin vida",
      sub: "Perdiste la mitad del oro y la XP del nivel. ¡A levantarse!",
    };
  }
  if (efecto.jefe?.vencido) {
    return {
      icono: "trophy",
      color: COLORES_JUEGO.oro,
      titulo: `¡Venciste a ${efecto.jefe.nombre}!`,
      sub:
        efecto.subioNivel > 0
          ? `Premio del jefe incluido · ¡y subiste a nivel ${personaje.nivel}!`
          : `+${efecto.xp} XP · +${efecto.oro} oro con el premio del jefe`,
    };
  }
  if (efecto.subioNivel > 0) {
    return {
      icono: "arrow-up-circle",
      color: COLORES_JUEGO.nivel,
      titulo: `¡Subiste a nivel ${personaje.nivel}!`,
      sub: "Tu vida se llenó otra vez.",
    };
  }
  if (efecto.logros.length > 0) {
    const l = efecto.logros[0];
    return {
      icono: l.icono,
      color: COLORES_JUEGO.xp,
      titulo: `Logro: ${l.nombre}`,
      sub: `${l.desc} · +${l.oro} oro`,
    };
  }
  if (efecto.tope) {
    return {
      icono: "hourglass-outline",
      color: colors.textSecondary,
      titulo: "Sin XP esta vez",
      sub: `${efecto.tope}. ¡Igual cuenta!`,
    };
  }
  const partes = [];
  if (efecto.xp) partes.push(`${efecto.xp > 0 ? "+" : ""}${efecto.xp} XP`);
  if (efecto.oro) partes.push(`${efecto.oro > 0 ? "+" : ""}${efecto.oro} oro`);
  if (efecto.hp) partes.push(`${efecto.hp > 0 ? "+" : ""}${efecto.hp} vida`);
  const positivo =
    efecto.xp > 0 || efecto.hp > 0 || (efecto.xp === 0 && efecto.oro > 0);
  return {
    icono:
      efecto.hp < 0 ? "heart-dislike-outline" : positivo ? "star" : ICONO_ORO,
    color:
      efecto.hp < 0
        ? COLORES_JUEGO.hp
        : positivo
          ? COLORES_JUEGO.xp
          : colors.textSecondary,
    titulo: partes.join(" · "),
    sub:
      efecto.jefe && efecto.jefe.dano > 0
        ? `${efecto.jefe.dano} de daño a ${efecto.jefe.nombre} · le quedan ${efecto.jefe.hp}`
        : null,
  };
}

export function AvisosJuego() {
  const insets = useSafeAreaInsets();
  const [aviso, setAviso] = useState(null);
  const opacidad = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);

  useEffect(() => {
    const quitar = escucharJuego((efecto, personaje) => {
      const a = textoDe(efecto, personaje);
      setAviso(a);
      if (efecto.subioNivel || efecto.logros.length || efecto.jefe?.vencido) {
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      }
      AccessibilityInfo.announceForAccessibility?.(
        `${a.titulo}${a.sub ? `. ${a.sub}` : ""}`,
      );
      opacidad.stopAnimation();
      Animated.timing(opacidad, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
      clearTimeout(timer.current);
      const larga =
        efecto.subioNivel || efecto.logros.length || efecto.murio || efecto.jefe?.vencido;
      timer.current = setTimeout(
        () => {
          Animated.timing(opacidad, {
            toValue: 0,
            duration: 250,
            useNativeDriver: true,
          }).start();
        },
        larga ? DURACION * 1.6 : DURACION,
      );
    });
    return () => {
      quitar();
      clearTimeout(timer.current);
    };
  }, [opacidad]);

  if (!aviso) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.contenedor, { top: insets.top + 8 }]}
    >
      <Animated.View
        style={[
          styles.aviso,
          { borderColor: aviso.color + "88", opacity: opacidad },
          {
            transform: [
              {
                translateY: opacidad.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-12, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Ionicons name={aviso.icono} size={20} color={aviso.color} />
        <View style={styles.textos}>
          <Text style={styles.titulo}>{aviso.titulo}</Text>
          {aviso.sub ? <Text style={styles.sub}>{aviso.sub}</Text> : null}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 100,
    elevation: 100,
  },
  aviso: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    maxWidth: "92%",
    backgroundColor: "#202020",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  textos: { flexShrink: 1 },
  titulo: { color: colors.text, fontWeight: "700", fontSize: 14 },
  sub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
});
