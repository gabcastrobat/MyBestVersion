import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";
import { COLORES_EXTERNOS } from "../../storage/calendariosExternos";
import { BottomSheet } from "../BottomSheet";
import { Boton } from "../Boton";
import { Campo } from "../Campo";

// "hace 3 min", "hace 2 h", "hace 4 días"
function haceCuanto(ms) {
  if (!ms) return "nunca";
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "justo ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

const PASOS = [
  "En un computador abre calendar.google.com (la app del celular no tiene esta opción).",
  "Toca ⚙️ Configuración y, a la izquierda, en «Configuración de mis calendarios», elige tu calendario.",
  "Baja hasta «Integrar el calendario» y copia la «Dirección secreta en formato iCal» (termina en .ics).",
  "Pásala al celular (un chat contigo mismo, Keep...) y pégala aquí abajo.",
];

/**
 * Hoja para conectar calendarios de Google (por su link iCal secreto) y
 * administrarlos: ver cuándo se actualizaron, cambiar color, quitarlos.
 */
export function HojaCalendarios({ visible, onClose, externos }) {
  const { calendarios, actualizando, actualizar, agregar, editar, quitar } = externos;
  const [agregando, setAgregando] = useState(false);
  const [url, setUrl] = useState("");
  const [nombre, setNombre] = useState("");
  const [color, setColor] = useState(COLORES_EXTERNOS[0]);
  const [error, setError] = useState("");
  const [conectando, setConectando] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setAgregando(calendarios.length === 0);
    setUrl("");
    setNombre("");
    setColor(COLORES_EXTERNOS[calendarios.length % COLORES_EXTERNOS.length]);
    setError("");
    // Solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  async function conectar() {
    if (conectando) return;
    setConectando(true);
    setError("");
    try {
      const cal = await agregar({ url, nombre, color });
      setAgregando(false);
      setUrl("");
      setNombre("");
      Alert.alert(
        "¡Conectado!",
        cal.total
          ? `«${cal.nombre}» ya se ve en tu calendario.`
          : `«${cal.nombre}» quedó conectado, pero por ahora no tiene eventos próximos.`,
      );
    } catch (e) {
      setError(e.message || "No se pudo conectar");
    } finally {
      setConectando(false);
    }
  }

  function confirmarQuitar(c) {
    Alert.alert(
      "Quitar calendario",
      `¿Dejar de ver «${c.nombre}» aquí? En Google no se borra nada.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Quitar", style: "destructive", onPress: () => quitar(c.id) },
      ],
    );
  }

  // Tocar el punto de color pasa al siguiente color
  function siguienteColor(c) {
    const i = COLORES_EXTERNOS.indexOf(c.color);
    editar(c.id, { color: COLORES_EXTERNOS[(i + 1) % COLORES_EXTERNOS.length] });
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Google Calendar" style={styles.hoja}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.ayuda}>
          Tus eventos de Google se ven en Día, Semana y Agenda junto a tus tareas y hábitos. Es
          solo para ver: para cambiarlos, edítalos en Google.
        </Text>

        {calendarios.map((c) => (
          <View key={c.id} style={styles.cal}>
            <TouchableOpacity
              onPress={() => siguienteColor(c)}
              style={styles.colorBtn}
              accessibilityRole="button"
              accessibilityLabel={`Cambiar el color de ${c.nombre}`}
            >
              <View style={[styles.punto, { backgroundColor: c.color }]} />
            </TouchableOpacity>
            <View style={styles.calInfo}>
              <Text style={styles.calNombre} numberOfLines={1}>
                {c.nombre}
              </Text>
              {c.error ? (
                <Text style={styles.calError} numberOfLines={3}>
                  {c.error}
                </Text>
              ) : (
                <Text style={styles.calDetalle}>
                  Actualizado {haceCuanto(c.actualizado)}
                  {Number.isFinite(c.total) ? ` · ${c.total} ${c.total === 1 ? "evento" : "eventos"}` : ""}
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={() => confirmarQuitar(c)}
              style={styles.iconoBtn}
              accessibilityRole="button"
              accessibilityLabel={`Quitar ${c.nombre}`}
            >
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))}

        {calendarios.length > 0 && (
          <TouchableOpacity
            style={styles.actualizar}
            onPress={() => actualizar().catch(() => {})}
            disabled={actualizando}
            accessibilityRole="button"
          >
            {actualizando ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : (
              <Ionicons name="refresh" size={16} color={colors.textSecondary} />
            )}
            <Text style={styles.actualizarTexto}>{actualizando ? "Actualizando…" : "Actualizar ahora"}</Text>
          </TouchableOpacity>
        )}

        {agregando ? (
          <View style={styles.form}>
            <Text style={styles.subtitulo}>Conectar un calendario</Text>
            {PASOS.map((p, i) => (
              <View key={i} style={styles.paso}>
                <Text style={styles.pasoNum}>{i + 1}</Text>
                <Text style={styles.pasoTexto}>{p}</Text>
              </View>
            ))}

            <Campo
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
              accessibilityLabel="Link iCal del calendario"
              value={url}
              onChangeText={(t) => {
                setUrl(t);
                if (error) setError("");
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.campoUrl}
            />
            <Campo
              placeholder="Nombre (opcional, ej: Universidad)"
              accessibilityLabel="Nombre del calendario"
              value={nombre}
              onChangeText={setNombre}
              error={error}
            />
            <View style={styles.colores} accessibilityLabel="Color">
              {COLORES_EXTERNOS.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setColor(c)}
                  style={[styles.colorOpcion, { backgroundColor: c }, color === c && styles.colorActivo]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: color === c }}
                  accessibilityLabel={`Color ${c}`}
                />
              ))}
            </View>

            <View style={styles.aviso}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.warning} />
              <Text style={styles.avisoTexto}>
                Ese link es como una llave: quien lo tenga ve tu calendario. Se guarda solo en este
                teléfono (no se sube a la nube) y se borra al cerrar sesión. Si se te filtra, en
                Google toca «Restablecer» y pega el nuevo.
                {Platform.OS === "web"
                  ? "\n\nEn la versión web Google no deja leerlo: conéctalo desde el celular."
                  : ""}
              </Text>
            </View>

            {conectando ? (
              <View style={styles.cargando}>
                <ActivityIndicator color={colors.text} />
                <Text style={styles.calDetalle}>Descargando tu calendario…</Text>
              </View>
            ) : (
              <Boton titulo="Conectar" onPress={conectar} />
            )}
            {calendarios.length > 0 && !conectando ? (
              <Boton titulo="Cancelar" variante="texto" onPress={() => setAgregando(false)} />
            ) : null}
          </View>
        ) : (
          <TouchableOpacity
            style={styles.agregar}
            onPress={() => setAgregando(true)}
            accessibilityRole="button"
          >
            <Ionicons name="add-circle-outline" size={20} color={colors.text} />
            <Text style={styles.agregarTexto}>Conectar otro calendario</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.nota}>
          Google actualiza ese link a su ritmo: un evento nuevo puede tardar un rato (a veces horas)
          en verse aquí.
        </Text>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hoja: { maxHeight: "90%" },
  ayuda: { color: colors.textSecondary, ...tipo.cuerpo, marginBottom: espacio.lg },
  cal: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    paddingVertical: espacio.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  colorBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  punto: { width: 16, height: 16, borderRadius: 8 },
  calInfo: { flex: 1 },
  calNombre: { color: colors.text, ...tipo.subtitulo },
  calDetalle: { color: colors.textSecondary, ...tipo.pie, marginTop: 2 },
  calError: { color: colors.warning, ...tipo.pie, marginTop: 2 },
  iconoBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  actualizar: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: espacio.xs,
    paddingVertical: espacio.sm,
    marginTop: espacio.xs,
    minHeight: 40,
  },
  actualizarTexto: { color: colors.textSecondary, ...tipo.cuerpo },
  form: { marginTop: espacio.md },
  subtitulo: { color: colors.text, ...tipo.subtitulo, marginBottom: espacio.sm },
  paso: { flexDirection: "row", gap: espacio.sm, marginBottom: espacio.sm },
  pasoNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.input,
    color: colors.text,
    textAlign: "center",
    lineHeight: 22,
    fontSize: 12,
    fontWeight: "700",
    overflow: "hidden",
  },
  pasoTexto: { flex: 1, color: colors.textSecondary, ...tipo.cuerpo },
  campoUrl: { marginTop: espacio.sm, fontSize: 13 },
  colores: { flexDirection: "row", gap: espacio.md, marginBottom: espacio.lg },
  colorOpcion: { width: 32, height: 32, borderRadius: 16 },
  colorActivo: { borderWidth: 3, borderColor: colors.text },
  aviso: {
    flexDirection: "row",
    gap: espacio.sm,
    backgroundColor: colors.input,
    borderRadius: radio.control,
    padding: espacio.md,
    marginBottom: espacio.lg,
  },
  avisoTexto: { flex: 1, color: colors.textSecondary, ...tipo.pie },
  cargando: { alignItems: "center", gap: espacio.sm, paddingVertical: espacio.md, marginBottom: espacio.md },
  agregar: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    paddingVertical: espacio.md,
    marginTop: espacio.sm,
    minHeight: 48,
  },
  agregarTexto: { color: colors.text, ...tipo.subtitulo },
  nota: { color: colors.textMuted, ...tipo.pie, marginTop: espacio.lg, marginBottom: espacio.sm },
});
