import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ANIMO_POR_CLAVE, ETIQUETA_POR_CLAVE } from "../../constants/bitacoras";
import { colors } from "../../constants/colors";
import { horaCorta } from "./utiles";

/**
 * Una entrada en la lista: barrita de color del ánimo, título (o la primera
 * línea del texto si no tiene), extracto de 3 líneas, hora y etiquetas.
 */
export function TarjetaBitacora({ entrada, onPress, onLongPress }) {
  const animo = entrada.animo ? ANIMO_POR_CLAVE[entrada.animo] : null;
  const lineas = entrada.texto.split("\n").filter((l) => l.trim());
  // Sin título: la primera línea hace de título y no se repite en el extracto
  const titulo = entrada.titulo || lineas[0] || "";
  const extracto = (entrada.titulo ? lineas : lineas.slice(1)).join(" ");

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}${animo ? `, ánimo ${animo.nombre}` : ""}`}
      accessibilityHint="Abre la entrada para leerla o editarla"
    >
      <View
        style={[
          styles.barra,
          { backgroundColor: animo?.color ?? colors.input },
        ]}
      />
      <View style={styles.cuerpo}>
        <View style={styles.cabecera}>
          {animo ? <Text style={styles.emoji}>{animo.emoji}</Text> : null}
          <Text style={styles.titulo} numberOfLines={1}>
            {titulo}
          </Text>
          <Text style={styles.hora}>{horaCorta(entrada.creadaEn)}</Text>
        </View>

        {extracto ? (
          <Text style={styles.extracto} numberOfLines={3}>
            {extracto}
          </Text>
        ) : null}

        {entrada.etiquetas.length > 0 ? (
          <View style={styles.etiquetas}>
            {entrada.etiquetas.map((clave) => {
              const e = ETIQUETA_POR_CLAVE[clave];
              if (!e) return null;
              return (
                <View key={clave} style={styles.chip}>
                  <Ionicons name={e.icono} size={11} color={colors.textSecondary} />
                  <Text style={styles.chipTexto}>{e.nombre}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 10,
  },
  barra: { width: 4 },
  cuerpo: { flex: 1, padding: 14, gap: 6 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 8 },
  emoji: { fontSize: 18 },
  titulo: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
  hora: { color: colors.textMuted, fontSize: 12 },
  extracto: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  etiquetas: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.input,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipTexto: { color: colors.textSecondary, fontSize: 11 },
});
