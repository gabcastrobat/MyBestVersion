import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { minutosAHora, proximosEventos } from "../../calendario/eventos";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";

const rango = (e) => (e.inicio === null ? "Todo el día" : `${minutosAHora(e.inicio)} – ${minutosAHora(e.fin)}`);

/**
 * Tarjeta "Agenda de hoy" para la pestaña Hoy: lo que viene de Google
 * Calendar hoy (o lo primero de mañana si ya no queda nada).
 * No se muestra si no hay calendarios conectados.
 *
 * @param {{ calendarios: object[], porDia: object }} externos  de useCalendariosExternos
 */
export function TarjetaAgenda({ externos, hoyStr, onPress }) {
  if (!externos.calendarios.length) return null;
  const ahora = new Date();
  const { hoy, manana } = proximosEventos(externos.porDia, hoyStr, ahora.getHours() * 60 + ahora.getMinutes());

  return (
    <TouchableOpacity
      style={styles.tarjeta}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={
        hoy.length
          ? `Agenda de hoy: ${hoy.map((e) => `${e.titulo}, ${rango(e)}`).join("; ")}`
          : manana
            ? `Hoy ya no tienes más eventos. Mañana: ${manana.titulo}, ${rango(manana)}`
            : "Hoy ya no tienes más eventos"
      }
    >
      <View style={styles.cabecera}>
        <Ionicons name="calendar-outline" size={18} color={colors.accent} />
        <Text style={styles.titulo}>Agenda de hoy</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </View>

      {hoy.map((e) => (
        <View key={`${e.calId}:${e.uid}:${e.inicio}`} style={styles.evento}>
          <View style={[styles.barra, { backgroundColor: e.color }]} />
          <View style={styles.info}>
            <Text style={styles.nombre} numberOfLines={1}>
              {e.titulo}
            </Text>
            <Text style={styles.detalle} numberOfLines={1}>
              {rango(e)}
              {e.lugar ? ` · ${e.lugar}` : ""}
            </Text>
          </View>
          {e.enCurso ? <Text style={styles.ahora}>Ahora</Text> : null}
        </View>
      ))}

      {!hoy.length ? (
        <Text style={styles.vacio}>
          Hoy ya no tienes más eventos.
          {manana ? (
            <Text style={styles.manana}>
              {"\n"}Mañana: {manana.titulo} · {rango(manana)}
            </Text>
          ) : null}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    marginBottom: espacio.lg,
    gap: espacio.sm,
  },
  cabecera: { flexDirection: "row", alignItems: "center", gap: espacio.sm },
  titulo: { ...tipo.subtitulo, color: colors.text, flex: 1 },
  evento: { flexDirection: "row", alignItems: "center", gap: espacio.sm },
  barra: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  info: { flex: 1 },
  nombre: { ...tipo.cuerpo, color: colors.text, fontWeight: "500" },
  detalle: { ...tipo.pie, color: colors.textSecondary },
  ahora: {
    ...tipo.etiqueta,
    color: colors.onAccent,
    backgroundColor: colors.accent,
    borderRadius: radio.pastilla,
    paddingHorizontal: espacio.sm,
    paddingVertical: 2,
    overflow: "hidden",
  },
  vacio: { ...tipo.cuerpo, color: colors.textSecondary },
  manana: { color: colors.text },
});
