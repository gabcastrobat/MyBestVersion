import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { estadoAyuno, formatoDuracion } from "../../comida/calculos";
import { colors } from "../../constants/colors";
import { Chips } from "../Chips";

const MORADO = colors.accent;
const PLANES = [12, 14, 16, 18, 20].map((h) => ({
  valor: String(h),
  texto: `${h}:${24 - h}`,
}));

/**
 * Temporizador de ayuno intermitente (12:12 hasta 20:4).
 * El tiempo corre aunque cierres la app: se guarda la hora de inicio.
 */
export function TarjetaAyuno({
  ayuno,
  metaHoras,
  ahora,
  onIniciar,
  onTerminar,
  onCancelar,
}) {
  const [plan, setPlan] = useState(String(metaHoras));
  const activo = ayuno.activo;
  const ultimos = ayuno.historial.slice(0, 7);
  const cumplidos = ultimos.filter((a) => a.cumplido).length;

  if (!activo) {
    return (
      <View style={styles.card}>
        <View style={styles.top}>
          <Ionicons name="timer-outline" size={18} color={MORADO} />
          <Text style={styles.titulo}>Ayuno intermitente</Text>
          {ultimos.length > 0 ? (
            <Text style={styles.meta}>
              {cumplidos}/{ultimos.length} recientes
            </Text>
          ) : null}
        </View>
        <Text style={styles.ayuda}>Horas de ayuno : horas para comer</Text>
        <Chips
          opciones={PLANES}
          valor={plan}
          onCambiar={setPlan}
          color={MORADO}
        />
        <TouchableOpacity
          style={styles.boton}
          onPress={() => onIniciar(Number(plan))}
          accessibilityRole="button"
          accessibilityLabel={`Empezar ayuno de ${plan} horas`}
        >
          <Text style={styles.botonTexto}>Empezar ayuno de {plan} h</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const e = estadoAyuno(activo, ahora);
  const fin = new Date(
    new Date(activo.inicio).getTime() + activo.metaHoras * 3600_000,
  );

  function terminar() {
    if (e.cumplido) return onTerminar();
    Alert.alert(
      "¿Terminar antes?",
      `Te faltan ${formatoDuracion(e.faltaMs)}. Quedará registrado como no cumplido, y está bien: escuchar al cuerpo también cuenta.`,
      [
        { text: "Seguir ayunando", style: "cancel" },
        { text: "Terminar", onPress: onTerminar },
        {
          text: "Lo inicié por error",
          style: "destructive",
          onPress: onCancelar,
        },
      ],
    );
  }

  return (
    <View
      style={[
        styles.card,
        e.cumplido && { borderColor: MORADO, borderWidth: 1 },
      ]}
    >
      <View style={styles.top}>
        <Ionicons name="timer" size={18} color={MORADO} />
        <Text style={styles.titulo}>
          {e.cumplido ? "¡Ayuno cumplido!" : "Ayunando"}
        </Text>
        <Text style={styles.meta}>Meta {activo.metaHoras} h</Text>
      </View>
      <Text style={styles.reloj}>
        {formatoDuracion(ahora - new Date(activo.inicio))}
      </Text>
      <View
        style={styles.barra}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Progreso del ayuno"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(e.progreso * 100),
        }}
      >
        <View style={[styles.relleno, { width: `${e.progreso * 100}%` }]} />
      </View>
      <Text style={styles.ayuda}>
        {e.cumplido
          ? "Ya puedes comer cuando quieras. Termínalo para ganar tu recompensa."
          : `Termina a las ${fin.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })} · faltan ${formatoDuracion(e.faltaMs)}`}
      </Text>
      <TouchableOpacity
        style={[styles.boton, !e.cumplido && styles.botonSec]}
        onPress={terminar}
        accessibilityRole="button"
      >
        <Text
          style={[styles.botonTexto, !e.cumplido && { color: colors.text }]}
        >
          {e.cumplido ? "Terminar y reclamar" : "Terminar ayuno"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  titulo: { flex: 1, color: colors.text, fontWeight: "700", fontSize: 15 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  ayuda: { color: colors.textSecondary, fontSize: 12, marginBottom: 10 },
  reloj: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "800",
    marginBottom: 8,
  },
  barra: {
    height: 8,
    backgroundColor: colors.input,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 8,
  },
  relleno: { height: "100%", backgroundColor: MORADO, borderRadius: 4 },
  boton: {
    backgroundColor: MORADO,
    borderRadius: 12,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  botonSec: { backgroundColor: colors.input },
  botonTexto: { color: "#111", fontWeight: "700" },
});
