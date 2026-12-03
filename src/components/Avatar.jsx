import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/colors";

/**
 * Foto de perfil redonda. Si no hay foto, o el archivo ya no existe en este
 * teléfono (ej: datos que llegaron de otro dispositivo), muestra la inicial.
 *
 * @param {string|null} foto    uri local de la foto
 * @param {string}      nombre  para sacar la inicial
 * @param {number}      tamano  diámetro en px
 */
export function Avatar({ foto, nombre, tamano = 44 }) {
  // Uri que falló al cargar: así, si cambias la foto, se vuelve a intentar
  const [fallida, setFallida] = useState(null);
  const inicial = (nombre ?? "").trim().charAt(0).toUpperCase();
  const redondo = { width: tamano, height: tamano, borderRadius: tamano / 2 };

  if (foto && fallida !== foto) {
    return (
      <Image
        source={{ uri: foto }}
        style={[redondo, styles.borde]}
        contentFit="cover"
        onError={() => setFallida(foto)}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[redondo, styles.vacio]}>
      {inicial ? (
        <Text style={[styles.inicial, { fontSize: tamano * 0.4 }]}>{inicial}</Text>
      ) : (
        <Ionicons name="person-outline" size={tamano * 0.45} color={colors.text} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  borde: { borderWidth: 1, borderColor: colors.border },
  vacio: {
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  inicial: { color: colors.text, fontWeight: "700" },
});
