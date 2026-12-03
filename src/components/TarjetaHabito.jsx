import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { CATEGORIAS } from "../constants/planMejora";
import { textoDias } from "../storage/alarmas";
import {
  diasEstaSemana,
  racha,
  ultimos7Dias,
  unidadRacha,
} from "../storage/plan";
import { hoy } from "../utils/fechas";
import { FilaMarcable } from "./FilaMarcable";

const LETRA_DIA = ["D", "L", "M", "X", "J", "V", "S"]; // por getDay()

/**
 * Tarjeta de un hábito (Hoy y Hábitos). Dos formas:
 * - Sin versión mínima: fila compacta, un toque la marca como hecha.
 * - Con versión mínima: tarjeta con botones "Hecho" y "Versión mínima".
 *
 * @param {Object}    habito
 * @param {Function}  onMarcar - recibe "completo" | "minimo"
 * @param {ReactNode} acciones - botones extra a la derecha (menú ⋯, etc.)
 * @param {boolean}   semana   - muestra el mini mapa de los últimos 7 días
 */
export function TarjetaHabito({ habito, onMarcar, acciones, semana = false }) {
  const fecha = hoy();
  const marca = habito.dias[fecha]; // "completo" | "minimo" | undefined
  const hecho = !!marca;
  const cfg = CATEGORIAS[habito.categoria] ?? CATEGORIAS.General;
  const n = racha(habito);
  const enSemanas = unidadRacha(habito) === "semanas";
  const enSemana = diasEstaSemana(habito);
  const fijos = habito.diasProgramados?.length ? habito.diasProgramados : null;

  const meta = [
    habito.hora,
    habito.categoria,
    habito.ancla ? "Ancla" : null,
    fijos ? textoDias(fijos) : null,
    habito.metaSemanal < 7 ? `${enSemana}/${habito.metaSemanal} esta semana` : null,
    n > 0 ? `🔥 ${textoRacha(n, enSemanas, !!fijos)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const mapa = semana ? <MapaSemana habito={habito} /> : null;

  function marcar(tipo) {
    if (marca !== tipo)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onMarcar(tipo);
  }

  if (!habito.minimo) {
    return (
      <FilaMarcable
        completada={hecho}
        onPress={() => marcar("completo")}
        etiqueta={`Hábito ${habito.nombre}${habito.hora ? `, ${habito.hora}` : ""}`}
        style={styles.fila}
        izquierda={
          <View style={[styles.check, hecho && styles.checkDone]}>
            {hecho && (
              <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
            )}
          </View>
        }
        acciones={acciones}
      >
        <Text style={[styles.nombre, hecho && styles.tachado]}>
          {habito.nombre}
        </Text>
        <Text style={styles.meta}>{meta}</Text>
        {mapa}
      </FilaMarcable>
    );
  }

  return (
    <View style={[styles.card, hecho && styles.cardHecha]}>
      <View style={styles.top}>
        <View style={[styles.icono, { backgroundColor: cfg.color + "22" }]}>
          <Ionicons name={cfg.icon} size={18} color={cfg.color} />
        </View>
        <View style={styles.info}>
          <Text style={[styles.nombre, hecho && styles.tachado]}>
            {habito.nombre}
          </Text>
          <Text style={styles.meta}>
            {meta ? `${meta} · ` : ""}Mínimo: {habito.minimo}
          </Text>
          {mapa}
        </View>
        {acciones}
      </View>
      <View style={styles.botones}>
        <TouchableOpacity
          style={[styles.marcaBtn, marca === "completo" && styles.marcaCompleto]}
          onPress={() => marcar("completo")}
          accessibilityRole="button"
          accessibilityState={{ selected: marca === "completo" }}
          accessibilityLabel={`Marcar hecho: ${habito.nombre}`}
        >
          <Text
            style={[
              styles.marcaText,
              marca === "completo" && styles.marcaTextActivo,
            ]}
          >
            ✓ Hecho
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.marcaBtn, marca === "minimo" && styles.marcaMinimo]}
          onPress={() => marcar("minimo")}
          accessibilityRole="button"
          accessibilityState={{ selected: marca === "minimo" }}
          accessibilityLabel={`Marcar versión mínima: ${habito.nombre}`}
        >
          <Text
            style={[
              styles.marcaText,
              marca === "minimo" && styles.marcaTextActivo,
            ]}
          >
            Versión mínima
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// "3 días", "2 semanas" o, con días fijos, "4 veces seguidas"
function textoRacha(n, enSemanas, fijos) {
  if (enSemanas) return `${n} semana${n === 1 ? "" : "s"}`;
  if (fijos) return n === 1 ? "1 vez" : `${n} veces seguidas`;
  return `${n} día${n === 1 ? "" : "s"}`;
}

/**
 * Los últimos 7 días del hábito en puntitos: verde = hecho, amarillo =
 * versión mínima, gris = tocaba y no se hizo, borde = no tocaba ese día.
 */
function MapaSemana({ habito }) {
  const dias = ultimos7Dias(habito);
  const hechos = dias.filter((d) => d.marca).length;
  return (
    <View
      style={styles.mapa}
      accessible
      accessibilityLabel={`Últimos 7 días: ${hechos} cumplidos`}
    >
      {dias.map((d) => {
        const [a, m, dd] = d.fecha.split("-").map(Number);
        const letra = LETRA_DIA[new Date(a, m - 1, dd).getDay()];
        return (
          <View key={d.fecha} style={styles.mapaDia}>
            <View
              style={[
                styles.punto,
                !d.toca && !d.marca && styles.puntoLibre,
                d.marca === "completo" && { backgroundColor: colors.success },
                d.marca === "minimo" && { backgroundColor: colors.warning },
              ]}
            />
            <Text style={[styles.letra, d.fecha === hoy() && styles.letraHoy]}>
              {letra}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { padding: 14, gap: 12 },
  mapa: { flexDirection: "row", gap: 6, marginTop: 8 },
  mapaDia: { alignItems: "center", gap: 2 },
  punto: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.input,
  },
  puntoLibre: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.input,
  },
  letra: { fontSize: 9, color: colors.textMuted },
  letraHoy: { color: colors.text, fontWeight: "700" },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  checkDone: { backgroundColor: colors.success, borderColor: colors.success },

  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  cardHecha: { opacity: 0.7 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icono: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1 },

  nombre: { color: colors.text, fontSize: 15, fontWeight: "500" },
  tachado: { textDecorationLine: "line-through", color: colors.textMuted },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 3 },

  botones: { flexDirection: "row", gap: 8 },
  marcaBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: colors.input,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  marcaCompleto: { backgroundColor: colors.success },
  marcaMinimo: { backgroundColor: colors.warning },
  marcaText: { color: colors.textSecondary, fontWeight: "600", fontSize: 13 },
  marcaTextActivo: { color: colors.onPrimary },
});
