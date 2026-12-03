import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";
import { jefeActual, jefeAnterior, PREMIO_JEFE } from "../../juego/jefe";
import { COLORES_JUEGO } from "./BarraStat";

const ROJO = COLORES_JUEGO.hp;

// Días que le quedan a la semana, contando hoy (domingo = 1)
function diasRestantes(ahora = new Date()) {
  return 7 - ((ahora.getDay() + 6) % 7);
}

/**
 * El jefe de la semana: su vida, cuánto le falta y cuánto queda de semana.
 *
 * @param {object}   personaje
 * @param {boolean}  compacta  versión de una línea (para Hoy)
 * @param {Function} onPress   opcional (en Hoy lleva a Personaje)
 */
export function TarjetaJefe({ personaje, compacta = false, onPress }) {
  if (!personaje) return null;
  const jefe = jefeActual(personaje);
  const anterior = jefeAnterior(personaje);
  const vencido = !!jefe.vencidoEn;
  const fraccion = jefe.hp / jefe.hpMax;
  const quedan = diasRestantes();
  const color = vencido ? COLORES_JUEGO.oro : ROJO;

  const estado = vencido
    ? `Vencido · +${PREMIO_JEFE.xp} XP y +${PREMIO_JEFE.oro} oro`
    : `${jefe.hp} de vida · ${quedan === 1 ? "último día" : `quedan ${quedan} días`}`;

  const Contenedor = onPress ? TouchableOpacity : View;

  if (compacta) {
    return (
      <Contenedor
        style={[styles.card, styles.compacta]}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={`Jefe de la semana: ${jefe.nombre}. ${estado}`}
      >
        <View style={[styles.icono, { backgroundColor: color + "22" }]}>
          <Ionicons name={vencido ? "trophy" : jefe.icono} size={20} color={color} />
        </View>
        <View style={styles.info}>
          <Text style={styles.nombreCompacto} numberOfLines={1}>
            {jefe.nombre}
          </Text>
          <View style={styles.pista}>
            <View
              style={[styles.relleno, { width: `${fraccion * 100}%`, backgroundColor: ROJO }]}
            />
          </View>
        </View>
        <Text style={[styles.cifra, vencido && { color }]}>
          {vencido ? "¡Vencido!" : `${jefe.hp}/${jefe.hpMax}`}
        </Text>
      </Contenedor>
    );
  }

  return (
    <View style={styles.card} accessibilityLabel={`Jefe de la semana: ${jefe.nombre}. ${estado}`}>
      <Text style={styles.etiqueta}>Jefe de la semana</Text>
      <View style={styles.cabecera}>
        <View style={[styles.iconoGrande, { backgroundColor: color + "22" }]}>
          <Ionicons name={vencido ? "trophy" : jefe.icono} size={30} color={color} />
        </View>
        <View style={styles.info}>
          <Text style={styles.nombre}>{jefe.nombre}</Text>
          <Text style={styles.frase}>
            {vencido ? "Lo derrotaste. El lunes llega otro." : `“${jefe.frase}”`}
          </Text>
        </View>
      </View>
      <View style={[styles.pista, styles.pistaGrande]}>
        <View
          style={[styles.relleno, { width: `${fraccion * 100}%`, backgroundColor: ROJO }]}
        />
      </View>
      <Text style={styles.estado}>{estado}</Text>
      <Text style={styles.ayuda}>
        Cada punto de XP que ganas le quita uno de vida. Si se escapa, no pasa nada.
      </Text>
      {anterior ? (
        <Text style={styles.anterior}>
          Semana pasada: {anterior.vencido ? "venciste a" : "se te escapó"} {anterior.nombre}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.lg,
  },
  compacta: { flexDirection: "row", alignItems: "center", gap: espacio.md, padding: espacio.md },
  icono: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  iconoGrande: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1 },
  etiqueta: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginBottom: espacio.md,
  },
  cabecera: { flexDirection: "row", alignItems: "center", gap: espacio.md },
  nombre: { ...tipo.titulo, color: colors.text },
  nombreCompacto: { ...tipo.subtitulo, color: colors.text, marginBottom: 6 },
  frase: { ...tipo.cuerpo, color: colors.textSecondary, fontStyle: "italic", marginTop: 2 },
  pista: { height: 6, borderRadius: 3, backgroundColor: colors.input, overflow: "hidden" },
  pistaGrande: { height: 10, borderRadius: 5, marginTop: espacio.lg },
  relleno: { height: "100%" },
  cifra: { ...tipo.pie, color: colors.textSecondary, fontWeight: "700" },
  estado: { ...tipo.cuerpo, color: colors.text, marginTop: espacio.sm },
  ayuda: { ...tipo.pie, color: colors.textSecondary, marginTop: espacio.xs },
  anterior: { ...tipo.pie, color: colors.textMuted, marginTop: espacio.sm },
});
