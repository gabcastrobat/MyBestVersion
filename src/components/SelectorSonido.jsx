import { Ionicons } from "@expo/vector-icons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { SONIDOS } from "../storage/alarmas";

// Los mismos .wav que app.json manda a res/raw, pero aquí empaquetados como
// assets de JS para poder escucharlos antes de elegir.
const ARCHIVOS = {
  clasica: require("../../assets/sounds/alarma_clasica.wav"),
  amanecer: require("../../assets/sounds/alarma_amanecer.wav"),
  campanas: require("../../assets/sounds/alarma_campanas.wav"),
  marimba: require("../../assets/sounds/alarma_marimba.wav"),
  retro: require("../../assets/sounds/alarma_retro.wav"),
  sirena: require("../../assets/sounds/alarma_sirena.wav"),
};

// Elegir el sonido de una alarma. Tocar uno lo elige y lo reproduce;
// tocar el que está sonando lo para. El reproductor se libera solo al
// cerrar el formulario (el Modal desmonta su contenido).
export default function SelectorSonido({ value, onChange }) {
  const player = useAudioPlayer(null);
  const { playing } = useAudioPlayerStatus(player);
  const [cargado, setCargado] = useState(null); // clave del sonido en el reproductor

  function tocar(clave) {
    onChange(clave);
    const archivo = ARCHIVOS[clave];
    if (!archivo) {
      // "Del celular": no hay un archivo que reproducir
      player.pause();
      return;
    }
    if (cargado === clave && playing) {
      player.pause();
      return;
    }
    if (cargado !== clave) {
      player.replace(archivo);
      setCargado(clave);
    }
    player.seekTo(0).catch(() => {});
    player.play();
  }

  return (
    <View style={styles.grid}>
      {Object.entries(SONIDOS).map(([clave, s]) => {
        const on = value === clave;
        const sonando = playing && cargado === clave;
        return (
          <TouchableOpacity
            key={clave}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => tocar(clave)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Sonido ${s.label}${sonando ? ", sonando" : ""}`}
          >
            <Text style={styles.icono}>{s.icono}</Text>
            <Text style={[styles.texto, on && styles.textoOn]} numberOfLines={1}>
              {s.label}
            </Text>
            {ARCHIVOS[clave] && (
              <Ionicons
                name={sonando ? "stop" : "play"}
                size={12}
                color={on ? colors.background : colors.textMuted}
              />
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.input,
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.success },
  icono: { fontSize: 15 },
  texto: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
  textoOn: { color: colors.background },
});
