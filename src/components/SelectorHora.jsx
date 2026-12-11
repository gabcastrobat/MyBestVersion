import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { a12, a24, fraseHora, sumarMinutos } from "../utils/hora12";

const HORAS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTOS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const dos = (n) => String(n).padStart(2, "0");

// Selector de hora sin reloj: se toca la hora, los minutos y si es mañana o tarde.
// Todo a la vista, nada de girar agujas ni adivinar el formato 24 h.
// `hora` es 0-23 (como se guarda la alarma); `onChange({ hora, minuto })`.
export default function SelectorHora({ hora, minuto, onChange }) {
  const { hora12, pm } = a12(hora);
  const set = (h12, esPm, min) => onChange({ hora: a24(h12, esPm), minuto: min });
  const ajustar = (delta) => onChange(sumarMinutos(hora, minuto, delta));

  return (
    <View>
      {/* La hora elegida, grande y con a. m. / p. m. imposible de no ver */}
      <View
        style={styles.display}
        accessible
        accessibilityLabel={`Sonará a las ${fraseHora(hora, minuto)}`}
      >
        <Text style={styles.displayHora}>
          {hora12}:{dos(minuto)}
        </Text>
        <View style={[styles.periodoPill, pm ? styles.pillPm : styles.pillAm]}>
          <Text style={styles.periodoPillTexto}>{pm ? "p. m." : "a. m."}</Text>
        </View>
      </View>
      <Text style={styles.frase}>Sonará a las {fraseHora(hora, minuto)}</Text>

      {/* Mañana o tarde: dos botones grandes */}
      <View style={styles.periodos} accessibilityRole="radiogroup">
        {[
          { esPm: false, icono: "☀️", titulo: "a. m.", sub: "Madrugada y mañana" },
          { esPm: true, icono: "🌙", titulo: "p. m.", sub: "Tarde y noche" },
        ].map((p) => {
          const on = pm === p.esPm;
          return (
            <TouchableOpacity
              key={p.titulo}
              style={[styles.periodo, on && styles.periodoOn]}
              onPress={() => set(hora12, p.esPm, minuto)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${p.titulo}, ${p.sub}`}
            >
              <Text style={styles.periodoIcono}>{p.icono}</Text>
              <View>
                <Text style={[styles.periodoTitulo, on && styles.textoOn]}>{p.titulo}</Text>
                <Text style={[styles.periodoSub, on && styles.textoOn]}>{p.sub}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Hora</Text>
      <View style={styles.grid}>
        {HORAS.map((h) => {
          const on = h === hora12;
          return (
            <TouchableOpacity
              key={h}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => set(h, pm, minuto)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${h} en punto`}
            >
              <Text style={[styles.chipTexto, on && styles.textoOn]}>{h}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Minutos</Text>
      <View style={styles.grid}>
        {MINUTOS.map((m) => {
          const on = m === minuto;
          return (
            <TouchableOpacity
              key={m}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => set(hora12, pm, m)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${m} minutos`}
            >
              <Text style={[styles.chipTexto, on && styles.textoOn]}>:{dos(m)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Para horas exactas como 6:07 */}
      <View style={styles.finoRow}>
        <TouchableOpacity
          style={styles.fino}
          onPress={() => ajustar(-1)}
          accessibilityLabel="Un minuto menos"
        >
          <Text style={styles.finoTexto}>− 1 min</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.fino}
          onPress={() => ajustar(1)}
          accessibilityLabel="Un minuto más"
        >
          <Text style={styles.finoTexto}>+ 1 min</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  display: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  displayHora: {
    color: colors.text,
    fontSize: 56,
    fontWeight: "200",
    fontVariant: ["tabular-nums"],
  },
  periodoPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  pillAm: { backgroundColor: colors.warning },
  pillPm: { backgroundColor: colors.accent },
  periodoPillTexto: { color: colors.onAccent, fontSize: 18, fontWeight: "700" },
  frase: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: "center",
    marginTop: 2,
  },
  periodos: { flexDirection: "row", gap: 10, marginTop: 16 },
  periodo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.input,
  },
  periodoOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  periodoIcono: { fontSize: 22 },
  periodoTitulo: { color: colors.text, fontSize: 17, fontWeight: "700" },
  periodoSub: { color: colors.textSecondary, fontSize: 11 },
  textoOn: { color: colors.onPrimary },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 16,
    marginBottom: 8,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    width: "14.5%",
    flexGrow: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.input,
  },
  chipOn: { backgroundColor: colors.primary },
  chipTexto: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  finoRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  fino: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.input,
  },
  finoTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
});
