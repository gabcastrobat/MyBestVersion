import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { BottomSheet } from "../src/components/BottomSheet";
import { Boton } from "../src/components/Boton";
import { Campo } from "../src/components/Campo";
import { Contadores } from "../src/components/Contadores";
import { EstadoError } from "../src/components/EstadoError";
import { EstadoVacio } from "../src/components/EstadoVacio";
import { FilaMarcable } from "../src/components/FilaMarcable";
import { colors } from "../src/constants/colors.js";
import { useCargaEnFoco } from "../src/hooks/useCargaEnFoco";
import { useTareas } from "../src/hooks/useTareas";
import { getHistorial } from "../src/storage/actividades";
import { hoy, sumarDias } from "../src/utils/fechas";

const prioridadConfig = {
  Alta: { color: colors.danger, icon: "arrow-up-circle-outline" },
  Media: { color: colors.warning, icon: "remove-circle-outline" },
  Baja: { color: colors.success, icon: "arrow-down-circle-outline" },
};

// Tareas completadas en días anteriores (el reset diario las quita de la
// lista, pero quedan en el historial de actividades)
const leerCompletadas = () => getHistorial("tarea", 60);

function etiquetaDia(fecha) {
  if (fecha === hoy()) return "Hoy";
  if (fecha === sumarDias(hoy(), -1)) return "Ayer";
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

export default function TareasScreen() {
  const { tareas, error: errorCarga, reintentar, agregar, toggle, editar, eliminar } =
    useTareas();
  const { datos: completadas } = useCargaEnFoco(leerCompletadas, []);
  const [verCompletadas, setVerCompletadas] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [nombre, setNombre] = useState("");
  const [prioridad, setPrioridad] = useState("Media");
  // null = creando una tarea nueva; un id = editando esa tarea.
  // Así el MISMO modal sirve para crear y para editar.
  const [editandoId, setEditandoId] = useState(null);
  const [error, setError] = useState("");
  // Fila deslizada abierta: se cierra si cancelas el borrado
  const abiertas = useRef({});

  function abrirNueva() {
    setEditandoId(null);
    setNombre("");
    setPrioridad("Media");
    setError("");
    setModalVisible(true);
  }

  function abrirEdicion(tarea) {
    Haptics.selectionAsync().catch(() => {});
    setEditandoId(tarea.id);
    setNombre(tarea.nombre);
    setPrioridad(tarea.prioridad);
    setError("");
    setModalVisible(true);
  }

  async function handleGuardar() {
    if (!nombre.trim()) {
      setError("Escribe qué tienes que hacer");
      return;
    }
    try {
      if (editandoId) await editar(editandoId, { nombre, prioridad });
      else await agregar({ nombre, prioridad });
      setModalVisible(false);
    } catch (e) {
      setError(e.message || "No se pudo guardar la tarea");
    }
  }

  function handleToggle(tarea) {
    // Vibración suave solo al completar (no al desmarcar)
    if (!tarea.completada)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    toggle(tarea.id);
  }

  function confirmarEliminar(tarea) {
    const cerrar = () => abiertas.current[tarea.id]?.close();
    Alert.alert(
      "Eliminar tarea",
      `¿Borrar "${tarea.nombre}"?`,
      [
        { text: "Cancelar", style: "cancel", onPress: cerrar },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => eliminar(tarea.id),
        },
      ],
      { cancelable: true, onDismiss: cerrar },
    );
  }

  const pendientes = tareas.filter((t) => !t.completada);
  const hechas = tareas.filter((t) => t.completada);

  // Completadas de días anteriores, agrupadas por día
  const anteriores = [];
  for (const a of completadas) {
    if (a.fecha === hoy()) continue; // las de hoy siguen en la lista
    const ultimo = anteriores[anteriores.length - 1];
    if (ultimo?.fecha === a.fecha) ultimo.items.push(a);
    else anteriores.push({ fecha: a.fecha, items: [a] });
  }

  if (errorCarga && tareas.length === 0) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <EstadoError
          mensaje="No se pudieron cargar tus tareas. Siguen guardadas en el teléfono."
          onReintentar={reintentar}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Contadores */}
      {tareas.length > 0 && (
        <Contadores
          pendientes={pendientes.length}
          completadas={hechas.length}
        />
      )}

      <FlatList
        data={[...pendientes, ...hechas]}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.lista}
        ListHeaderComponent={
          tareas.length > 0 ? (
            <Text style={styles.pista}>
              Toca para completar · mantén para editar · desliza para borrar
            </Text>
          ) : null
        }
        ListEmptyComponent={
          <EstadoVacio
            icono="checkmark-done-outline"
            titulo="Sin tareas"
            subtitulo="Agrega tu primera tarea del día"
          />
        }
        ListFooterComponent={
          anteriores.length > 0 ? (
            <View style={styles.completadasBox}>
              <TouchableOpacity
                style={styles.completadasHeader}
                onPress={() => setVerCompletadas((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: verCompletadas }}
              >
                <Ionicons
                  name="trophy-outline"
                  size={16}
                  color={colors.textSecondary}
                />
                <Text style={styles.completadasTitulo}>
                  Completadas antes
                </Text>
                <Ionicons
                  name={verCompletadas ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
              {verCompletadas &&
                anteriores.map((d) => (
                  <View key={d.fecha} style={styles.completadasDia}>
                    <Text style={styles.completadasFecha}>
                      {etiquetaDia(d.fecha)}
                    </Text>
                    {d.items.map((a) => (
                      <Text key={a.id} style={styles.completadaItem}>
                        ✓ {a.nombre}
                      </Text>
                    ))}
                  </View>
                ))}
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          const cfg = prioridadConfig[item.prioridad] ?? prioridadConfig.Media;
          return (
            <ReanimatedSwipeable
              ref={(r) => {
                abiertas.current[item.id] = r;
              }}
              friction={2}
              rightThreshold={60}
              overshootRight={false}
              renderRightActions={() => (
                <View style={styles.borrarFondo}>
                  <Ionicons name="trash-outline" size={20} color="#fff" />
                  <Text style={styles.borrarTexto}>Borrar</Text>
                </View>
              )}
              onSwipeableOpen={() => confirmarEliminar(item)}
            >
              <FilaMarcable
                completada={item.completada}
                onPress={() => handleToggle(item)}
                onLongPress={() => abrirEdicion(item)}
                etiqueta={`${item.nombre}, prioridad ${item.prioridad}`}
                accionesLector={[
                  { nombre: "editar", etiqueta: "Editar", onPress: () => abrirEdicion(item) },
                  { nombre: "borrar", etiqueta: "Borrar", onPress: () => confirmarEliminar(item) },
                ]}
                izquierda={
                  <>
                    <View
                      style={[
                        styles.prioridadBar,
                        { backgroundColor: cfg.color },
                      ]}
                    />
                    <View
                      style={[
                        styles.checkBox,
                        item.completada && {
                          backgroundColor: colors.success,
                          borderColor: colors.success,
                        },
                      ]}
                    >
                      {item.completada && (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={colors.onPrimary}
                        />
                      )}
                    </View>
                  </>
                }
              >
                <View style={styles.cardInfo}>
                  <Text
                    style={[styles.nombre, item.completada && styles.completada]}
                  >
                    {item.nombre}
                  </Text>
                  <View style={styles.tagRow}>
                    <Ionicons
                      name={cfg.icon}
                      size={12}
                      color={item.completada ? colors.textMuted : cfg.color}
                    />
                    <Text
                      style={[
                        styles.prioridadText,
                        { color: item.completada ? colors.textMuted : cfg.color },
                      ]}
                    >
                      {item.prioridad}
                    </Text>
                  </View>
                </View>
              </FilaMarcable>
            </ReanimatedSwipeable>
          );
        }}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={abrirNueva}
        accessibilityRole="button"
      >
        <Ionicons name="add" size={22} color={colors.background} />
        <Text style={styles.fabText}>Nueva tarea</Text>
      </TouchableOpacity>

      <BottomSheet
        visible={modalVisible}
        onClose={() => setModalVisible(false)} // botón atrás de Android
        titulo={editandoId ? "Editar tarea" : "Nueva tarea"}
      >
        <Campo
          placeholder="¿Qué tienes que hacer?"
          value={nombre}
          onChangeText={(t) => {
            setNombre(t);
            if (error) setError("");
          }}
          error={error}
          multiline
          style={styles.inputTarea}
        />
        <Text style={styles.label}>Prioridad</Text>
        <View style={styles.prioridadRow}>
          {Object.entries(prioridadConfig).map(([p, cfg]) => (
            <TouchableOpacity
              key={p}
              style={[
                styles.prioridadBtn,
                prioridad === p && {
                  backgroundColor: cfg.color + "33",
                  borderColor: cfg.color,
                },
              ]}
              onPress={() => setPrioridad(p)}
              accessibilityRole="radio"
              accessibilityState={{ selected: prioridad === p }}
              accessibilityLabel={`Prioridad ${p}`}
            >
              <Ionicons
                name={cfg.icon}
                size={18}
                color={prioridad === p ? cfg.color : colors.textMuted}
              />
              <Text
                style={[
                  styles.prioridadBtnText,
                  prioridad === p && { color: cfg.color },
                ]}
              >
                {p}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Boton
          titulo={editandoId ? "Guardar cambios" : "Guardar tarea"}
          onPress={handleGuardar}
        />
        <Boton
          titulo="Cancelar"
          variante="texto"
          onPress={() => setModalVisible(false)}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  lista: { padding: 16, paddingBottom: 100 },

  prioridadBar: { width: 3, alignSelf: "stretch" },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 12,
  },
  cardInfo: { paddingVertical: 14, paddingRight: 14 },
  centrado: { justifyContent: "center" },
  pista: { fontSize: 11, color: colors.textMuted, marginBottom: 10, textAlign: "center" },
  borrarFondo: {
    backgroundColor: colors.danger,
    borderRadius: 14,
    marginBottom: 10,
    marginLeft: 8,
    width: 96,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  borrarTexto: { color: "#fff", fontSize: 12, fontWeight: "600" },
  completadasBox: { marginTop: 16 },
  completadasHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  completadasTitulo: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
  completadasDia: { marginTop: 8 },
  completadasFecha: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 4,
    textTransform: "capitalize",
  },
  completadaItem: { color: colors.textMuted, fontSize: 14, paddingVertical: 2 },
  nombre: {
    fontSize: 15,
    fontWeight: "500",
    color: colors.text,
    marginBottom: 4,
  },
  completada: { textDecorationLine: "line-through", color: colors.textMuted },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  prioridadText: { fontSize: 12, fontWeight: "500" },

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

  inputTarea: { minHeight: 50 },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 8,
    marginTop: 4,
  },
  prioridadRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
  prioridadBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: "transparent",
    gap: 4,
  },
  prioridadBtnText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "500",
  },
});
