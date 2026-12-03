import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ANIMOS, ETIQUETAS, PREGUNTAS } from "../../constants/bitacoras";
import { colors } from "../../constants/colors";
import { useKeyboardOverlap } from "../../hooks/useKeyboardOverlap";
import { fechaLocal, hoy } from "../../utils/fechas";
import { aDate, contarPalabras, etiquetaDia } from "./utiles";

function preguntaAlAzar(actual) {
  const otras = PREGUNTAS.filter((p) => p !== actual);
  return otras[Math.floor(Math.random() * otras.length)];
}

function vacio(fecha) {
  return { fecha: fecha ?? hoy(), titulo: "", texto: "", animo: null, etiquetas: [] };
}

/**
 * Editor a pantalla completa (escribir necesita espacio, por eso no es
 * una BottomSheet). Sirve para crear y para editar.
 *
 * @param {boolean}  visible
 * @param {Object}   entrada     - null = nueva; una entrada = editar esa
 * @param {string}   fechaInicial - día por defecto al crear (ej: el filtrado)
 * @param {Function} onGuardar   - recibe { fecha, titulo, texto, animo, etiquetas }
 * @param {Function} onEliminar  - solo al editar
 * @param {Function} onCerrar
 */
export function EditorBitacora({
  visible,
  entrada,
  fechaInicial,
  onGuardar,
  onEliminar,
  onCerrar,
}) {
  const insets = useSafeAreaInsets();
  const { overlap, onLayout } = useKeyboardOverlap();
  const [datos, setDatos] = useState(vacio());
  const [pregunta, setPregunta] = useState(PREGUNTAS[0]);
  const [verCalendario, setVerCalendario] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  // Copia de cómo estaba al abrir: para saber si hay cambios sin guardar
  const original = useRef("");
  const textoRef = useRef(null);

  useEffect(() => {
    if (!visible) return;
    const inicio = entrada
      ? {
          fecha: entrada.fecha,
          titulo: entrada.titulo,
          texto: entrada.texto,
          animo: entrada.animo,
          etiquetas: entrada.etiquetas,
        }
      : vacio(fechaInicial);
    setDatos(inicio);
    original.current = JSON.stringify(inicio);
    setPregunta(preguntaAlAzar());
    setVerCalendario(false);
    setError("");
    setGuardando(false);
  }, [visible, entrada, fechaInicial]);

  function cambiar(campo, valor) {
    setDatos((d) => ({ ...d, [campo]: valor }));
    if (error) setError("");
  }

  function alternarEtiqueta(clave) {
    setDatos((d) => ({
      ...d,
      etiquetas: d.etiquetas.includes(clave)
        ? d.etiquetas.filter((e) => e !== clave)
        : [...d.etiquetas, clave],
    }));
  }

  function usarPregunta() {
    setDatos((d) => ({
      ...d,
      texto: d.texto.trim() ? `${d.texto.trimEnd()}\n\n${pregunta}\n` : `${pregunta}\n`,
    }));
    setPregunta(preguntaAlAzar(pregunta));
    textoRef.current?.focus();
  }

  function intentarCerrar() {
    if (JSON.stringify(datos) === original.current) {
      onCerrar();
      return;
    }
    Alert.alert("¿Descartar cambios?", "Lo que escribiste no se guardará.", [
      { text: "Seguir escribiendo", style: "cancel" },
      { text: "Descartar", style: "destructive", onPress: onCerrar },
    ]);
  }

  async function guardar() {
    if (!datos.titulo.trim() && !datos.texto.trim()) {
      setError("Escribe algo antes de guardar, aunque sea una línea.");
      return;
    }
    if (guardando) return;
    setGuardando(true);
    try {
      await onGuardar(datos);
    } catch (e) {
      setError(e.message || "No se pudo guardar");
      setGuardando(false);
    }
  }

  function confirmarEliminar() {
    Alert.alert("Eliminar entrada", "Esta entrada se borrará para siempre.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: onEliminar },
    ]);
  }

  const palabras = contarPalabras(datos.texto);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={intentarCerrar} // botón atrás de Android
    >
      <View
        style={[
          styles.pantalla,
          { paddingTop: insets.top, paddingBottom: Math.max(overlap, insets.bottom) },
        ]}
        onLayout={onLayout}
      >
        {/* Barra superior */}
        <View style={styles.barra}>
          <TouchableOpacity
            onPress={intentarCerrar}
            style={styles.icono}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.barraTitulo}>
            {entrada ? "Editar entrada" : "Nueva entrada"}
          </Text>
          {entrada ? (
            <TouchableOpacity
              onPress={confirmarEliminar}
              style={styles.icono}
              accessibilityRole="button"
              accessibilityLabel="Eliminar entrada"
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={guardar}
            style={styles.guardar}
            disabled={guardando}
            accessibilityRole="button"
          >
            <Text style={styles.guardarTexto}>Guardar</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
        >
          {/* Fecha */}
          <TouchableOpacity
            style={styles.fecha}
            onPress={() => setVerCalendario((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={`Fecha: ${etiquetaDia(datos.fecha)}. Cambiar`}
          >
            <Ionicons name="calendar-outline" size={15} color={colors.textSecondary} />
            <Text style={styles.fechaTexto}>{etiquetaDia(datos.fecha)}</Text>
            <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
          </TouchableOpacity>
          {verCalendario && (
            <DateTimePicker
              value={aDate(datos.fecha)}
              mode="date"
              maximumDate={new Date()}
              display={Platform.OS === "ios" ? "inline" : "default"}
              themeVariant="dark"
              onChange={(event, fecha) => {
                // Android abre un diálogo que se cierra solo; en iOS el
                // calendario queda en línea hasta volver a tocar la fecha.
                if (Platform.OS !== "ios") setVerCalendario(false);
                if (event.type === "set" && fecha) cambiar("fecha", fechaLocal(fecha));
              }}
            />
          )}

          {/* Ánimo */}
          <Text style={styles.label}>¿Cómo te sentiste?</Text>
          <View style={styles.animos}>
            {ANIMOS.map((a) => {
              const activo = datos.animo === a.clave;
              return (
                <TouchableOpacity
                  key={a.clave}
                  style={[
                    styles.animo,
                    activo && { backgroundColor: a.color + "26", borderColor: a.color },
                  ]}
                  // Tocar el mismo otra vez lo quita: el ánimo es opcional
                  onPress={() => cambiar("animo", activo ? null : a.clave)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={a.nombre}
                >
                  <Text style={[styles.animoEmoji, !activo && datos.animo && styles.apagado]}>
                    {a.emoji}
                  </Text>
                  <Text style={[styles.animoNombre, activo && { color: a.color }]}>
                    {a.nombre}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Título */}
          <TextInput
            value={datos.titulo}
            onChangeText={(t) => cambiar("titulo", t)}
            placeholder="Título (opcional)"
            placeholderTextColor={colors.textMuted}
            style={styles.titulo}
            maxLength={80}
            returnKeyType="next"
            onSubmitEditing={() => textoRef.current?.focus()}
            accessibilityLabel="Título"
          />

          {/* Pregunta guía */}
          <View style={styles.pregunta}>
            <Ionicons name="sparkles-outline" size={16} color={colors.accent} />
            <TouchableOpacity
              style={styles.preguntaTextoBox}
              onPress={usarPregunta}
              accessibilityRole="button"
              accessibilityHint="Agrega esta pregunta al texto"
            >
              <Text style={styles.preguntaTexto}>{pregunta}</Text>
              <Text style={styles.preguntaAyuda}>Toca para usarla</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setPregunta(preguntaAlAzar(pregunta))}
              style={styles.icono}
              accessibilityRole="button"
              accessibilityLabel="Otra pregunta"
            >
              <Ionicons name="shuffle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Texto */}
          <TextInput
            ref={textoRef}
            value={datos.texto}
            onChangeText={(t) => cambiar("texto", t)}
            placeholder="¿Qué pasó hoy? ¿Qué estás pensando?"
            placeholderTextColor={colors.textMuted}
            style={styles.texto}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Texto de la entrada"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {/* Etiquetas */}
          <Text style={styles.label}>Etiquetas</Text>
          <View style={styles.etiquetas}>
            {ETIQUETAS.map((e) => {
              const activa = datos.etiquetas.includes(e.clave);
              return (
                <TouchableOpacity
                  key={e.clave}
                  style={[styles.chip, activa && styles.chipActivo]}
                  onPress={() => alternarEtiqueta(e.clave)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: activa }}
                >
                  <Ionicons
                    name={e.icono}
                    size={14}
                    color={activa ? colors.onPrimary : colors.textSecondary}
                  />
                  <Text style={[styles.chipTexto, activa && styles.chipTextoActivo]}>
                    {e.nombre}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.contador}>
            {palabras} {palabras === 1 ? "palabra" : "palabras"}
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  barra: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 4,
  },
  barraTitulo: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
  icono: { padding: 10, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  guardar: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    minHeight: 40,
    justifyContent: "center",
    marginLeft: 4,
  },
  guardarTexto: { color: colors.onPrimary, fontWeight: "700", fontSize: 14 },

  contenido: { padding: 16, paddingBottom: 40 },
  fecha: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  fechaTexto: { color: colors.text, fontSize: 13, fontWeight: "500" },

  label: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 12,
    marginBottom: 8,
  },
  animos: { flexDirection: "row", gap: 6 },
  animo: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "transparent",
    gap: 4,
  },
  animoEmoji: { fontSize: 24 },
  apagado: { opacity: 0.4 },
  animoNombre: { color: colors.textMuted, fontSize: 11, fontWeight: "500" },

  titulo: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    paddingVertical: 12,
    marginTop: 12,
  },
  pregunta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.accent + "14",
    borderColor: colors.accent + "40",
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 12,
    marginBottom: 8,
  },
  preguntaTextoBox: { flex: 1, paddingVertical: 10 },
  preguntaTexto: { color: colors.text, fontSize: 14 },
  preguntaAyuda: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  texto: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 24,
    minHeight: 220,
    paddingVertical: 8,
  },
  error: { color: colors.danger, fontSize: 13, marginTop: 4 },

  etiquetas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: 18,
    paddingHorizontal: 12,
    minHeight: 36,
  },
  chipActivo: { backgroundColor: colors.primary },
  chipTexto: { color: colors.textSecondary, fontSize: 13 },
  chipTextoActivo: { color: colors.onPrimary, fontWeight: "600" },
  contador: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "right",
    marginTop: 16,
  },
});
