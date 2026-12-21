import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EstadoError } from "../src/components/EstadoError";
import { EstadoVacio } from "../src/components/EstadoVacio";
import { colors } from "../src/constants/colors.js";
import { espacio, radio, tipo } from "../src/constants/tema";
import { useKeyboardOverlap } from "../src/hooks/useKeyboardOverlap";
import { useNotas } from "../src/hooks/useNotas";
import { TIPOS_NOTA } from "../src/storage/notas";

// Notas e ideas: aparte de las bitácoras (que son el diario del día).
// Aquí va lo suelto que quieres guardar o retomar después.

const FILTROS = [
  { id: "todas", texto: "Todas" },
  { id: "idea", texto: "Ideas", icono: TIPOS_NOTA.idea.icono },
  { id: "nota", texto: "Notas", icono: TIPOS_NOTA.nota.icono },
];

// Sin tildes y en minúsculas: así "cancion" encuentra "canción"
function normalizar(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function haceCuanto(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? "ayer" : `hace ${d} días`;
  return new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
}

export default function NotasScreen() {
  const { notas, cargando, error, reintentar, crear, editar, alternarFijada, borrar } = useNotas();
  const [filtro, setFiltro] = useState("todas");
  const [busqueda, setBusqueda] = useState("");
  const [editorVisible, setEditorVisible] = useState(false);
  // null = nueva; una nota = editando esa
  const [editando, setEditando] = useState(null);

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return notas.filter((n) => {
      if (filtro !== "todas" && n.tipo !== filtro) return false;
      return !q || normalizar(`${n.titulo} ${n.texto}`).includes(q);
    });
  }, [notas, filtro, busqueda]);

  const cuenta = useMemo(
    () => ({
      todas: notas.length,
      idea: notas.filter((n) => n.tipo === "idea").length,
      nota: notas.filter((n) => n.tipo === "nota").length,
    }),
    [notas],
  );

  function abrir(nota) {
    setEditando(nota);
    setEditorVisible(true);
  }

  async function guardar(datos) {
    if (editando) await editar(editando.id, datos);
    else await crear(datos);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setEditorVisible(false);
  }

  async function eliminarAbierta() {
    if (!editando) return;
    await borrar(editando.id);
    setEditorVisible(false);
  }

  function opciones(nota) {
    const nombre = nota.titulo || nota.texto.slice(0, 40);
    Alert.alert(nombre, undefined, [
      { text: nota.fijada ? "Desfijar" : "Fijar arriba", onPress: () => alternarFijada(nota.id) },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () =>
          Alert.alert("Eliminar", `¿Borrar "${nombre}"?`, [
            { text: "Cancelar", style: "cancel" },
            { text: "Eliminar", style: "destructive", onPress: () => borrar(nota.id) },
          ]),
      },
      { text: "Cancelar", style: "cancel" },
    ]);
  }

  if (cargando) {
    return (
      <View style={[styles.container, styles.centro]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, styles.centro]}>
        <EstadoError mensaje="No pude cargar tus notas." onReintentar={reintentar} />
      </View>
    );
  }

  const hayFiltro = !!busqueda.trim() || filtro !== "todas";
  // Con el filtro "Ideas" puesto, lo nuevo nace como idea
  const tipoNuevo = filtro === "idea" ? "idea" : "nota";

  return (
    <View style={styles.container}>
      <FlatList
        data={visibles}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          notas.length > 0 ? (
            <>
              <View style={styles.filtros} accessibilityRole="radiogroup">
                {FILTROS.map((f) => {
                  const activo = filtro === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.filtro, activo && styles.filtroActivo]}
                      onPress={() => setFiltro(f.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: activo }}
                      accessibilityLabel={`${f.texto}, ${cuenta[f.id]}`}
                    >
                      {f.icono ? (
                        <Ionicons name={f.icono} size={14} color={activo ? colors.onAccent : colors.textSecondary} />
                      ) : null}
                      <Text style={[styles.filtroTexto, activo && { color: colors.onAccent }]}>
                        {f.texto} · {cuenta[f.id]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.buscador}>
                <Ionicons name="search" size={16} color={colors.textMuted} />
                <TextInput
                  value={busqueda}
                  onChangeText={setBusqueda}
                  placeholder="Buscar en tus notas e ideas"
                  placeholderTextColor={colors.textMuted}
                  style={styles.buscadorInput}
                  returnKeyType="search"
                  accessibilityLabel="Buscar en tus notas e ideas"
                />
                {busqueda ? (
                  <TouchableOpacity
                    onPress={() => setBusqueda("")}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Borrar búsqueda"
                  >
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </>
          ) : null
        }
        renderItem={({ item }) => (
          <TarjetaNota nota={item} onPress={() => abrir(item)} onLongPress={() => opciones(item)} />
        )}
        ListEmptyComponent={
          hayFiltro ? (
            <EstadoVacio
              icono="search-outline"
              titulo="Nada por aquí"
              subtitulo="Prueba con otra palabra o cambia el filtro"
            />
          ) : (
            <EstadoVacio
              icono="bulb-outline"
              titulo="Sin notas todavía"
              subtitulo="Esa idea que se te ocurrió hace rato: anótala antes de que se vaya."
            />
          )
        }
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => abrir(null)}
        accessibilityRole="button"
      >
        <Ionicons name={TIPOS_NOTA[tipoNuevo].icono} size={20} color={colors.background} />
        <Text style={styles.fabText}>{tipoNuevo === "idea" ? "Nueva idea" : "Nueva nota"}</Text>
      </TouchableOpacity>

      <EditorNota
        visible={editorVisible}
        nota={editando}
        tipoInicial={tipoNuevo}
        onGuardar={guardar}
        onEliminar={eliminarAbierta}
        onCerrar={() => setEditorVisible(false)}
      />
    </View>
  );
}

function TarjetaNota({ nota, onPress, onLongPress }) {
  const t = TIPOS_NOTA[nota.tipo] || TIPOS_NOTA.nota;
  const esIdea = nota.tipo === "idea";
  const lineas = nota.texto.split("\n").filter((l) => l.trim());
  // Sin título: la primera línea hace de título y no se repite en el extracto
  const titulo = nota.titulo || lineas[0] || "";
  const extracto = (nota.titulo ? lineas : lineas.slice(1)).join(" ");

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${t.nombre}${nota.fijada ? " fijada" : ""}: ${titulo}`}
      accessibilityHint="Toca para abrirla. Mantén presionado para fijarla o borrarla"
    >
      <View style={[styles.barra, { backgroundColor: esIdea ? colors.accent : colors.input }]} />
      <View style={styles.cuerpo}>
        <View style={styles.cabecera}>
          <Ionicons name={t.icono} size={16} color={esIdea ? colors.accent : colors.textSecondary} />
          <Text style={styles.titulo} numberOfLines={1}>
            {titulo}
          </Text>
          {nota.fijada ? <Ionicons name="pin" size={14} color={colors.accent} /> : null}
        </View>
        {extracto ? (
          <Text style={styles.extracto} numberOfLines={3}>
            {extracto}
          </Text>
        ) : null}
        <Text style={styles.fecha}>{haceCuanto(nota.actualizadaEn)}</Text>
      </View>
    </TouchableOpacity>
  );
}

function vacio(tipoNota) {
  return { tipo: tipoNota, titulo: "", texto: "", fijada: false };
}

/** Editor a pantalla completa: crear y editar. */
function EditorNota({ visible, nota, tipoInicial, onGuardar, onEliminar, onCerrar }) {
  const insets = useSafeAreaInsets();
  const { overlap, onLayout } = useKeyboardOverlap();
  const [datos, setDatos] = useState(vacio("nota"));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  // Cómo estaba al abrir: para saber si hay cambios sin guardar
  const original = useRef("");

  useEffect(() => {
    if (!visible) return;
    const inicio = nota
      ? { tipo: nota.tipo, titulo: nota.titulo, texto: nota.texto, fijada: !!nota.fijada }
      : vacio(tipoInicial);
    setDatos(inicio);
    original.current = JSON.stringify(inicio);
    setError("");
    setGuardando(false);
  }, [visible, nota, tipoInicial]);

  function cambiar(campo, valor) {
    setDatos((d) => ({ ...d, [campo]: valor }));
    if (error) setError("");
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
    Alert.alert("Eliminar", "Se borrará para siempre.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: onEliminar },
    ]);
  }

  const esIdea = datos.tipo === "idea";

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={intentarCerrar}>
      <View
        style={[
          styles.pantalla,
          { paddingTop: insets.top, paddingBottom: Math.max(overlap, insets.bottom) },
        ]}
        onLayout={onLayout}
      >
        <View style={styles.barraEditor}>
          <TouchableOpacity
            onPress={intentarCerrar}
            style={styles.icono}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.barraTitulo}>
            {nota ? "Editar" : esIdea ? "Nueva idea" : "Nueva nota"}
          </Text>
          <TouchableOpacity
            onPress={() => cambiar("fijada", !datos.fijada)}
            style={styles.icono}
            accessibilityRole="switch"
            accessibilityState={{ checked: datos.fijada }}
            accessibilityLabel="Fijar arriba"
          >
            <Ionicons
              name={datos.fijada ? "pin" : "pin-outline"}
              size={20}
              color={datos.fijada ? colors.accent : colors.textSecondary}
            />
          </TouchableOpacity>
          {nota ? (
            <TouchableOpacity
              onPress={confirmarEliminar}
              style={styles.icono}
              accessibilityRole="button"
              accessibilityLabel="Eliminar"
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

        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
          {/* ¿Nota o idea? */}
          <View style={styles.filtros} accessibilityRole="radiogroup">
            {Object.entries(TIPOS_NOTA).map(([id, t]) => {
              const activo = datos.tipo === id;
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.filtro, activo && styles.filtroActivo]}
                  onPress={() => cambiar("tipo", id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={t.nombre}
                >
                  <Ionicons name={t.icono} size={14} color={activo ? colors.onAccent : colors.textSecondary} />
                  <Text style={[styles.filtroTexto, activo && { color: colors.onAccent }]}>{t.nombre}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            value={datos.titulo}
            onChangeText={(v) => cambiar("titulo", v)}
            placeholder="Título (opcional)"
            placeholderTextColor={colors.textMuted}
            style={styles.inputTitulo}
            maxLength={120}
            returnKeyType="next"
            accessibilityLabel="Título"
          />
          <TextInput
            value={datos.texto}
            onChangeText={(v) => cambiar("texto", v)}
            placeholder={
              esIdea
                ? "¿Qué se te ocurrió? Escríbela tal cual, ya la pulirás después."
                : "Escribe lo que quieras guardar…"
            }
            placeholderTextColor={colors.textMuted}
            style={styles.inputTexto}
            multiline
            textAlignVertical="top"
            autoFocus={!nota}
            accessibilityLabel="Texto"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centro: { justifyContent: "center", alignItems: "center" },
  lista: { padding: espacio.lg, paddingBottom: 100 },

  filtros: { flexDirection: "row", gap: espacio.sm, marginBottom: espacio.md, flexWrap: "wrap" },
  filtro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: radio.pastilla,
    paddingHorizontal: 14,
    minHeight: 36,
  },
  filtroActivo: { backgroundColor: colors.accent },
  filtroTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },

  buscador: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    marginBottom: espacio.md,
  },
  buscadorInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10 },

  card: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    overflow: "hidden",
    marginBottom: 10,
  },
  barra: { width: 4 },
  cuerpo: { flex: 1, padding: 14, gap: 6 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 8 },
  titulo: { flex: 1, ...tipo.subtitulo, color: colors.text },
  extracto: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  fecha: { ...tipo.pie, color: colors.textMuted },

  fab: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: colors.primary,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 8,
  },
  fabText: { color: colors.background, fontWeight: "600", fontSize: 15 },

  pantalla: { flex: 1, backgroundColor: colors.background },
  barraEditor: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: espacio.sm,
    paddingVertical: espacio.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 4,
  },
  icono: { padding: 10, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  barraTitulo: { flex: 1, ...tipo.subtitulo, color: colors.text, marginLeft: 4 },
  guardar: {
    backgroundColor: colors.primary,
    borderRadius: radio.control,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginLeft: 4,
  },
  guardarTexto: { color: colors.onPrimary, fontWeight: "700" },
  contenido: { padding: espacio.lg, gap: espacio.sm, flexGrow: 1 },
  inputTitulo: { ...tipo.titulo, color: colors.text, paddingVertical: espacio.sm },
  inputTexto: { flex: 1, minHeight: 240, color: colors.text, fontSize: 16, lineHeight: 24 },
  error: { color: colors.danger, fontSize: 13 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
