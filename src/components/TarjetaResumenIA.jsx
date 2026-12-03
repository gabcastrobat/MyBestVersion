import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { espacio, radio, tipo } from "../constants/tema";
import { generarResumenSemana, getResumenes } from "../storage/resumenSemana";
import { useVersionDatos } from "../sync/sesion";
import { hoy } from "../utils/fechas";
import { Boton } from "./Boton";

const fechaCorta = (f) => {
  const [a, m, d] = f.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
};

function Lista({ icono, color, titulo, items }) {
  if (!items?.length) return null;
  return (
    <View style={styles.bloque}>
      <Text style={styles.bloqueTitulo}>{titulo}</Text>
      {items.map((t, i) => (
        <View key={i} style={styles.item}>
          <Ionicons name={icono} size={16} color={color} style={styles.itemIcono} />
          <Text style={styles.itemTexto}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Resumen de los últimos 7 días escrito por la IA. Muestra el último que
 * hay y permite pedir uno nuevo (uno por día; pedirlo otra vez lo reemplaza).
 */
export function TarjetaResumenIA() {
  const versionDatos = useVersionDatos();
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      let activo = true;
      getResumenes()
        .then((l) => activo && setResumen(l[0] ?? null))
        .catch(() => {});
      return () => {
        activo = false;
      };
    }, [versionDatos]),
  );

  async function generar() {
    setCargando(true);
    setError(null);
    try {
      setResumen(await generarResumenSemana());
    } catch (e) {
      setError(e.message ?? "No se pudo armar el resumen.");
    } finally {
      setCargando(false);
    }
  }

  const deHoy = resumen?.hasta === hoy();

  return (
    <View style={styles.card}>
      <View style={styles.cabecera}>
        <Ionicons name="sparkles" size={18} color={colors.accent} />
        <Text style={styles.titulo}>Tu semana, según la IA</Text>
      </View>

      {resumen ? (
        <>
          <Text style={styles.rango}>
            {fechaCorta(resumen.desde)} – {fechaCorta(resumen.hasta)}
          </Text>
          <Text style={styles.titular}>{resumen.titular}</Text>
          <Text style={styles.resumen}>{resumen.resumen}</Text>
          <Lista icono="checkmark-circle" color={colors.success} titulo="Lo que salió bien" items={resumen.logros} />
          <Lista icono="construct-outline" color={colors.warning} titulo="Para ajustar" items={resumen.mejorar} />
          <Lista icono="arrow-forward-circle" color={colors.accent} titulo="Plan para la próxima semana" items={resumen.plan} />
          {resumen.frase ? <Text style={styles.frase}>🐹 {resumen.frase}</Text> : null}
        </>
      ) : (
        <Text style={styles.vacio}>
          Un resumen de tus últimos 7 días: lo que salió bien, qué ajustar y 3 pasos para la
          próxima semana.
        </Text>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {cargando ? (
        <View style={styles.cargando}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.cargandoTexto}>Leyendo tu semana…</Text>
        </View>
      ) : deHoy ? (
        <TouchableOpacity onPress={generar} style={styles.otraVez} accessibilityRole="button">
          <Text style={styles.otraVezTexto}>Generar otra versión</Text>
        </TouchableOpacity>
      ) : (
        <Boton titulo={resumen ? "Resumir los últimos 7 días" : "Generar mi resumen"} onPress={generar} />
      )}
      <Text style={styles.privacidad}>
        Se envían solo tus números de la semana y los nombres de hábitos y tareas. El texto de
        tus bitácoras no sale del teléfono.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.lg,
    borderWidth: 1,
    borderColor: colors.accent + "33",
  },
  cabecera: { flexDirection: "row", alignItems: "center", gap: espacio.sm, marginBottom: espacio.sm },
  titulo: { ...tipo.subtitulo, color: colors.text },
  rango: { ...tipo.pie, color: colors.textSecondary },
  titular: { ...tipo.titulo, color: colors.text, marginTop: espacio.xs },
  resumen: { ...tipo.cuerpo, color: colors.textSecondary, marginTop: espacio.sm, lineHeight: 20 },
  bloque: { marginTop: espacio.md },
  bloqueTitulo: { ...tipo.etiqueta, color: colors.textSecondary, textTransform: "uppercase", marginBottom: 6 },
  item: { flexDirection: "row", gap: espacio.sm, marginBottom: 6 },
  itemIcono: { marginTop: 2 },
  itemTexto: { ...tipo.cuerpo, color: colors.text, flex: 1, lineHeight: 20 },
  frase: { ...tipo.cuerpo, color: colors.accent, fontStyle: "italic", marginTop: espacio.md, marginBottom: espacio.sm },
  vacio: { ...tipo.cuerpo, color: colors.textSecondary, marginBottom: espacio.md, lineHeight: 20 },
  error: { ...tipo.pie, color: colors.danger, marginVertical: espacio.sm },
  cargando: { flexDirection: "row", alignItems: "center", gap: espacio.sm, minHeight: 48 },
  cargandoTexto: { ...tipo.cuerpo, color: colors.textSecondary },
  otraVez: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  otraVezTexto: { ...tipo.cuerpo, color: colors.textSecondary, textDecorationLine: "underline" },
  privacidad: { ...tipo.pie, color: colors.textMuted, marginTop: espacio.sm },
});
