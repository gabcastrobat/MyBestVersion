import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { espacio, radio } from "../../constants/tema";
import { fechaLocal, hoy, sumarDias } from "../../utils/fechas";
import { aDate } from "../../utils/periodos";

/**
 * Chips Hoy / Ayer / Otro día (con calendario) para elegir el día de un
 * gasto o ingreso. No deja elegir días futuros.
 *
 * @param {string}   fecha     "YYYY-MM-DD"
 * @param {Function} onCambiar recibe la fecha nueva
 */
export function SelectorDia({ fecha, onCambiar }) {
  const [verCalendario, setVerCalendario] = useState(false);
  const ayer = sumarDias(hoy(), -1);
  const otro = fecha !== hoy() && fecha !== ayer;

  return (
    <>
      <Text style={styles.label}>Día</Text>
      <View style={styles.chipsRow}>
        {[
          { valor: hoy(), texto: "Hoy" },
          { valor: ayer, texto: "Ayer" },
        ].map((o) => (
          <TouchableOpacity
            key={o.texto}
            style={[styles.chip, fecha === o.valor && styles.chipActivo]}
            onPress={() => onCambiar(o.valor)}
            accessibilityRole="radio"
            accessibilityState={{ selected: fecha === o.valor }}
          >
            <Text style={[styles.chipTexto, fecha === o.valor && styles.chipTextoActivo]}>
              {o.texto}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.chip, otro && styles.chipActivo]}
          onPress={() => setVerCalendario(true)}
          accessibilityRole="button"
          accessibilityLabel="Elegir otro día"
        >
          <Ionicons
            name="calendar-outline"
            size={14}
            color={otro ? colors.onPrimary : colors.textSecondary}
          />
          <Text style={[styles.chipTexto, otro && styles.chipTextoActivo]}>
            {otro
              ? aDate(fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" })
              : "Otro día"}
          </Text>
        </TouchableOpacity>
      </View>
      {verCalendario && (
        <DateTimePicker
          value={aDate(fecha)}
          mode="date"
          maximumDate={new Date()}
          display={Platform.OS === "ios" ? "inline" : "default"}
          themeVariant="dark"
          onChange={(event, elegida) => {
            // Android: diálogo que se cierra solo. iOS: calendario en
            // línea que se esconde al elegir un día.
            setVerCalendario(false);
            if (event.type === "set" && elegida) onCambiar(fechaLocal(elegida));
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: espacio.sm,
    marginTop: espacio.xs,
  },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.md },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radio.pastilla,
    backgroundColor: colors.input,
  },
  chipActivo: { backgroundColor: colors.primary },
  chipTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
  chipTextoActivo: { color: colors.onPrimary },
});
