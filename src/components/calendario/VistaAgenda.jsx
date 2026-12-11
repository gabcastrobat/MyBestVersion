import { Ionicons } from "@expo/vector-icons";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { minutosAHora } from "../../calendario/eventos";
import { CALENDARIOS } from "../../calendario/estilo";
import { colors } from "../../constants/colors";
import { EstadoVacio } from "../EstadoVacio";

const aDate = (fecha) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
};

/**
 * Vista "Agenda" estilo Google Calendar: los próximos días con algo, uno
 * debajo del otro, con la fecha a la izquierda.
 *
 * @param {{ fecha: string, eventos: object[] }[]} dias  (ya filtrados; sin vacíos)
 * @param {string}   hoyStr
 * @param {Function} onEvento   (evento) → tocar un evento
 * @param {Function} onDia      (fecha) → tocar la fecha (abre la vista Día)
 * @param {Function} onMas      → cargar más días
 */
export function VistaAgenda({ dias, hoyStr, onEvento, onDia, onMas }) {
  return (
    <FlatList
      data={dias}
      keyExtractor={(d) => d.fecha}
      contentContainerStyle={styles.lista}
      ListEmptyComponent={
        <EstadoVacio
          icono="calendar-clear-outline"
          titulo="Nada en la agenda"
          subtitulo="Programa una tarea con el botón + o toca un hueco en la vista Día"
        />
      }
      ListFooterComponent={
        <TouchableOpacity style={styles.mas} onPress={onMas} accessibilityRole="button">
          <Text style={styles.masTexto}>Ver más días</Text>
          <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      }
      renderItem={({ item }) => {
        const d = aDate(item.fecha);
        const esHoy = item.fecha === hoyStr;
        return (
          <View style={styles.dia}>
            <TouchableOpacity
              style={styles.fecha}
              onPress={() => onDia(item.fecha)}
              accessibilityRole="button"
              accessibilityLabel={`Ver ${d.toLocaleDateString("es-CO", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}`}
            >
              <Text style={[styles.fechaSemana, esHoy && styles.rojo]}>
                {d.toLocaleDateString("es-CO", { weekday: "short" }).replace(".", "")}
              </Text>
              <View style={[styles.circulo, esHoy && styles.circuloHoy]}>
                <Text style={styles.fechaNumero}>{d.getDate()}</Text>
              </View>
              {d.getDate() === 1 || item === dias[0] ? (
                <Text style={styles.fechaMes}>
                  {d.toLocaleDateString("es-CO", { month: "short" }).replace(".", "")}
                </Text>
              ) : null}
            </TouchableOpacity>

            <View style={styles.eventos}>
              {item.eventos.map((ev) => {
                const color = ev.color ?? CALENDARIOS[ev.tipo]?.color ?? colors.accent;
                const label = ev.calNombre ?? CALENDARIOS[ev.tipo]?.label ?? "";
                return (
                  <TouchableOpacity
                    key={ev.id}
                    style={[styles.evento, { backgroundColor: color }, ev.hecho && styles.hecho]}
                    onPress={() => onEvento(ev)}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[styles.eventoTitulo, ev.hecho && styles.tachado]}
                      numberOfLines={2}
                    >
                      {ev.hecho ? "✓ " : ""}
                      {ev.titulo}
                    </Text>
                    <Text style={styles.eventoDetalle} numberOfLines={1}>
                      {ev.inicio === null
                        ? "Todo el día"
                        : `${minutosAHora(ev.inicio)} – ${minutosAHora(ev.fin)}`}
                      {" · "}
                      {label}
                      {ev.lugar ? ` · ${ev.lugar}` : ""}
                      {ev.vencida ? " · vencida" : ""}
                      {ev.avisar ? " · 🔔" : ""}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  lista: { padding: 16, paddingBottom: 100 },
  dia: { flexDirection: "row", gap: 12, marginBottom: 16 },
  fecha: { width: 44, alignItems: "center" },
  fechaSemana: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  rojo: { color: "#FF5A5F" },
  circulo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  circuloHoy: { backgroundColor: "#FF5A5F" },
  fechaNumero: { color: colors.text, fontSize: 18, fontWeight: "600" },
  fechaMes: { color: colors.textMuted, fontSize: 11 },
  eventos: { flex: 1, gap: 6 },
  evento: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  hecho: { opacity: 0.45 },
  eventoTitulo: { color: colors.onAccent, fontSize: 14, fontWeight: "600" },
  eventoDetalle: { color: colors.onAccent, fontSize: 12, opacity: 0.8, marginTop: 2 },
  tachado: { textDecorationLine: "line-through" },
  mas: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
  },
  masTexto: { color: colors.textSecondary, fontSize: 14 },
});
