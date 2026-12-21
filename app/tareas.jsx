import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { BottomSheet } from "../src/components/BottomSheet";
import { Boton } from "../src/components/Boton";
import { Campo } from "../src/components/Campo";
import { Chips } from "../src/components/Chips";
import { Contadores } from "../src/components/Contadores";
import { EstadoError } from "../src/components/EstadoError";
import { EstadoVacio } from "../src/components/EstadoVacio";
import { FilaMarcable } from "../src/components/FilaMarcable";
import { colors } from "../src/constants/colors.js";
import { useCargaEnFoco } from "../src/hooks/useCargaEnFoco";
import { useTareas } from "../src/hooks/useTareas";
import { getHistorial } from "../src/storage/actividades";
import { pedirPermisos } from "../src/storage/notificaciones";
import { fechaLocal, hoy, sumarDias } from "../src/utils/fechas";
import { formatHora, horaADate } from "../src/utils/horas";
import {
  DURACION_POR_DEFECTO,
  esFechaValida,
  estaVencida,
  HORA_AVISO_POR_DEFECTO,
  momentoAviso,
  tareasDeHoy,
  tareasProgramadas,
} from "../src/utils/tareasProgramadas";

const prioridadConfig = {
  Alta: { color: colors.danger, icon: "arrow-up-circle-outline" },
  Media: { color: colors.warning, icon: "remove-circle-outline" },
  Baja: { color: colors.success, icon: "arrow-down-circle-outline" },
};

// Tareas completadas en días anteriores (el reset diario las quita de la
// lista, pero quedan en el historial de actividades)
const leerCompletadas = () => getHistorial("tarea", 60);

const aDate = (fecha) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
};

function etiquetaDia(fecha) {
  if (fecha === hoy()) return "Hoy";
  if (fecha === sumarDias(hoy(), -1)) return "Ayer";
  return aDate(fecha).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

// "Hoy", "Mañana" o "vie, 12 dic" (para chips y etiquetas cortas)
function etiquetaCorta(fecha) {
  if (fecha === hoy()) return "Hoy";
  if (fecha === sumarDias(hoy(), 1)) return "Mañana";
  if (fecha === sumarDias(hoy(), -1)) return "Ayer";
  return aDate(fecha).toLocaleDateString("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

// Cabecera de cada día en "Programadas": "Mañana", "Viernes 12 de diciembre"
function etiquetaLarga(fecha) {
  if (fecha === sumarDias(hoy(), 1)) return "Mañana";
  const t = aDate(fecha).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Duración del bloque en el calendario (solo con hora)
const DURACIONES = [
  { valor: "15", texto: "15 min" },
  { valor: "30", texto: "30 min" },
  { valor: "60", texto: "1 h" },
  { valor: "120", texto: "2 h" },
  { valor: "180", texto: "3 h" },
];

// Opciones de duración; si la tarea trae otra (ej: 90 min), se agrega como chip
function opcionesDuracion(actual) {
  if (DURACIONES.some((d) => Number(d.valor) === actual)) return DURACIONES;
  const h = Math.floor(actual / 60);
  const m = actual % 60;
  const texto = [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
  return [...DURACIONES, { valor: String(actual), texto }];
}

// Texto de la fecha/hora de una tarea en su fila (null si no tiene fecha)
function textoProgramacion(t) {
  if (!t.fecha) return null;
  if (estaVencida(t, hoy())) return `Vencida · ${etiquetaCorta(t.fecha)}`;
  if (t.fecha === hoy()) return t.hora ? `Hoy · ${t.hora}` : "Hoy";
  return `${etiquetaCorta(t.fecha)}${t.hora ? ` · ${t.hora}` : ""}`;
}

export default function TareasScreen() {
  const router = useRouter();
  // Desde el calendario: ?fecha=YYYY-MM-DD[&min=minutos] crea una tarea en ese
  // día (y hora); ?editar=<id> abre esa tarea
  const { fecha: fechaParam, min: minParam, editar: editarParam } = useLocalSearchParams();
  const { tareas, cargando, error: errorCarga, reintentar, agregar, toggle, editar, eliminar } =
    useTareas();
  const { datos: completadas } = useCargaEnFoco(leerCompletadas, []);
  const [verCompletadas, setVerCompletadas] = useState(false);
  const [verProgramadas, setVerProgramadas] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [nombre, setNombre] = useState("");
  const [prioridad, setPrioridad] = useState("Media");
  // Programación: fecha "YYYY-MM-DD" | null, hora Date | null, avisar
  const [fecha, setFecha] = useState(null);
  const [hora, setHora] = useState(null);
  const [avisar, setAvisar] = useState(true);
  const [duracion, setDuracion] = useState(DURACION_POR_DEFECTO);
  const [picker, setPicker] = useState(null); // null | "date" | "time"
  // null = creando una tarea nueva; un id = editando esa tarea.
  // Así el MISMO modal sirve para crear y para editar.
  const [editandoId, setEditandoId] = useState(null);
  const [error, setError] = useState("");
  // Fila deslizada abierta: se cierra si cancelas el borrado
  const abiertas = useRef({});

  // ?fecha=YYYY-MM-DD[&min=…] llega desde el calendario (el botón + o tocar un
  // hueco de la grilla): abre una tarea nueva con ese día y hora ya elegidos.
  useEffect(() => {
    if (!fechaParam) return;
    if (esFechaValida(fechaParam)) {
      const minutos = Number(minParam);
      let horaInicial = null;
      if (minParam !== undefined && Number.isFinite(minutos)) {
        horaInicial = new Date();
        horaInicial.setHours(Math.floor(minutos / 60), minutos % 60, 0, 0);
      }
      setEditandoId(null);
      setNombre("");
      setPrioridad("Media");
      setFecha(fechaParam);
      setHora(horaInicial);
      setDuracion(DURACION_POR_DEFECTO);
      setAvisar(true);
      setError("");
      setModalVisible(true);
    }
    router.setParams({ fecha: undefined, min: undefined });
  }, [fechaParam, minParam, router]);

  // ?editar=<id> (tocar una tarea en el calendario): abre su edición en
  // cuanto las tareas están cargadas
  useEffect(() => {
    if (!editarParam || cargando) return;
    const tarea = tareas.find((t) => t.id === editarParam);
    if (tarea) {
      setEditandoId(tarea.id);
      setNombre(tarea.nombre);
      setPrioridad(tarea.prioridad);
      setFecha(tarea.fecha ?? null);
      setHora(tarea.hora ? horaADate(tarea.hora) : null);
      setDuracion(tarea.duracion || DURACION_POR_DEFECTO);
      setAvisar(tarea.fecha ? !!tarea.avisar : true);
      setError("");
      setModalVisible(true);
    }
    router.setParams({ editar: undefined });
  }, [editarParam, cargando, tareas, router]);

  function abrirNueva() {
    setEditandoId(null);
    setNombre("");
    setPrioridad("Media");
    setFecha(null);
    setHora(null);
    setDuracion(DURACION_POR_DEFECTO);
    setAvisar(true);
    setError("");
    setModalVisible(true);
  }

  function abrirEdicion(tarea) {
    Haptics.selectionAsync().catch(() => {});
    setEditandoId(tarea.id);
    setNombre(tarea.nombre);
    setPrioridad(tarea.prioridad);
    setFecha(tarea.fecha ?? null);
    setHora(tarea.hora ? horaADate(tarea.hora) : null);
    setDuracion(tarea.duracion || DURACION_POR_DEFECTO);
    // Si aún no estaba programada, al ponerle fecha el aviso arranca prendido
    setAvisar(tarea.fecha ? !!tarea.avisar : true);
    setError("");
    setModalVisible(true);
  }

  async function handleGuardar() {
    if (!nombre.trim()) {
      setError("Escribe qué tienes que hacer");
      return;
    }
    const datos = {
      nombre,
      prioridad,
      fecha,
      hora: fecha && hora ? formatHora(hora) : null,
      avisar: !!fecha && avisar,
      duracion: fecha && hora ? duracion : null,
    };
    try {
      if (editandoId) await editar(editandoId, datos);
      else await agregar(datos);
      setModalVisible(false);
      // El permiso se pide justo cuando hace falta (la primera vez que
      // programas un aviso), no antes
      if (datos.avisar) pedirPermisos();
    } catch (e) {
      setError(e.message || "No se pudo guardar la tarea");
    }
  }

  // Chips de "¿Cuándo?"
  const manana = sumarDias(hoy(), 1);
  const valorCuando =
    fecha === null ? "sin" : fecha === hoy() ? "hoy" : fecha === manana ? "manana" : "otro";
  const opcionesCuando = [
    { valor: "sin", texto: "Sin fecha" },
    { valor: "hoy", texto: "Hoy" },
    { valor: "manana", texto: "Mañana" },
    {
      valor: "otro",
      texto: valorCuando === "otro" ? etiquetaCorta(fecha) : "Otro día",
      icono: "calendar-outline",
    },
  ];

  function elegirCuando(v) {
    if (v === "sin") {
      setFecha(null);
      setHora(null);
    } else if (v === "hoy") setFecha(hoy());
    else if (v === "manana") setFecha(manana);
    else setPicker("date");
  }

  function onPicker(event, elegida) {
    const modo = picker;
    setPicker(null);
    // "set" = confirmó; "dismissed" = canceló
    if (event.type !== "set" || !elegida) return;
    if (modo === "date") setFecha(fechaLocal(elegida));
    else setHora(elegida);
  }

  // Texto bajo el interruptor: cuándo llegará el aviso
  let textoAviso = null;
  if (fecha && avisar) {
    const horaTxt = hora ? formatHora(hora) : HORA_AVISO_POR_DEFECTO;
    const cuando = momentoAviso({ fecha, hora: horaTxt });
    const dia = fecha === hoy() || fecha === manana
      ? etiquetaCorta(fecha).toLowerCase()
      : `el ${etiquetaCorta(fecha)}`;
    textoAviso =
      cuando <= new Date()
        ? "Esa hora ya pasó: no te llegará aviso."
        : `Te aviso ${dia} a las ${horaTxt}${hora ? "" : " (ponle hora si quieres otra)"}.`;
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

  // Lo de hoy (incluye lo vencido y lo programado para hoy) y lo que viene
  const hoyStr = hoy();
  const deHoy = tareasDeHoy(tareas, hoyStr);
  const futuras = tareasProgramadas(tareas, hoyStr);
  const pendientes = deHoy.filter((t) => !t.completada);
  const hechas = deHoy.filter((t) => t.completada);

  // Programadas agrupadas por día (ya vienen ordenadas por fecha y hora)
  const porDia = [];
  for (const t of futuras) {
    const ultimo = porDia[porDia.length - 1];
    if (ultimo?.fecha === t.fecha) ultimo.items.push(t);
    else porDia.push({ fecha: t.fecha, items: [t] });
  }

  // Completadas de días anteriores, agrupadas por día
  const anteriores = [];
  for (const a of completadas) {
    if (a.fecha === hoyStr) continue; // las de hoy siguen en la lista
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

  function renderFila(item) {
    const cfg = prioridadConfig[item.prioridad] ?? prioridadConfig.Media;
    const programacion = textoProgramacion(item);
    const vencida = estaVencida(item, hoyStr);
    const colorProg = item.completada
      ? colors.textMuted
      : vencida
        ? colors.warning
        : colors.textSecondary;
    return (
      <ReanimatedSwipeable
        key={item.id}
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
          etiqueta={`${item.nombre}, prioridad ${item.prioridad}${
            programacion ? `, ${programacion}` : ""
          }`}
          accionesLector={[
            { nombre: "editar", etiqueta: "Editar", onPress: () => abrirEdicion(item) },
            { nombre: "borrar", etiqueta: "Borrar", onPress: () => confirmarEliminar(item) },
          ]}
          izquierda={
            <>
              <View
                style={[styles.prioridadBar, { backgroundColor: cfg.color }]}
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
                  <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                )}
              </View>
            </>
          }
        >
          <View style={styles.cardInfo}>
            <Text style={[styles.nombre, item.completada && styles.completada]}>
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
              {programacion && (
                <>
                  <Ionicons
                    name={item.avisar ? "notifications-outline" : "calendar-outline"}
                    size={12}
                    color={colorProg}
                    style={styles.tagSeparado}
                  />
                  <Text style={[styles.prioridadText, { color: colorProg }]}>
                    {programacion}
                  </Text>
                </>
              )}
            </View>
          </View>
        </FilaMarcable>
      </ReanimatedSwipeable>
    );
  }

  return (
    <View style={styles.container}>
      {/* Contadores (solo lo de hoy: lo programado no cuenta todavía) */}
      {deHoy.length > 0 && (
        <Contadores pendientes={pendientes.length} completadas={hechas.length} />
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
          futuras.length > 0 ? (
            <EstadoVacio
              icono="sunny-outline"
              titulo="Nada para hoy"
              subtitulo="Tus tareas programadas están abajo"
            />
          ) : (
            <EstadoVacio
              icono="checkmark-done-outline"
              titulo="Sin tareas"
              subtitulo="Agrega tu primera tarea del día o prográmala para otro día"
            />
          )
        }
        renderItem={({ item }) => renderFila(item)}
        ListFooterComponent={
          <>
            {porDia.length > 0 && (
              <View style={styles.completadasBox}>
                <TouchableOpacity
                  style={styles.completadasHeader}
                  onPress={() => setVerProgramadas((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: verProgramadas }}
                >
                  <Ionicons name="calendar-outline" size={16} color={colors.accent} />
                  <Text style={styles.completadasTitulo}>
                    Programadas · {futuras.length}
                  </Text>
                  <Ionicons
                    name={verProgramadas ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
                {verProgramadas &&
                  porDia.map((d) => (
                    <View key={d.fecha} style={styles.completadasDia}>
                      <Text style={styles.programadaFecha}>
                        {etiquetaLarga(d.fecha)}
                      </Text>
                      {d.items.map(renderFila)}
                    </View>
                  ))}
              </View>
            )}

            {anteriores.length > 0 && (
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
                  <Text style={styles.completadasTitulo}>Completadas antes</Text>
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
            )}
          </>
        }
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
        <ScrollView keyboardShouldPersistTaps="handled">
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

          {/* ¿Cuándo? Sin fecha = tarea de hoy, como siempre */}
          <Text style={styles.label}>¿Cuándo?</Text>
          <Chips
            opciones={opcionesCuando}
            valor={valorCuando}
            onCambiar={elegirCuando}
            color={colors.accent}
          />

          {fecha && (
            <>
              <View style={styles.horaFila}>
                <TouchableOpacity
                  style={styles.horaBtn}
                  onPress={() => setPicker("time")}
                  accessibilityRole="button"
                  accessibilityLabel={hora ? `Hora: ${formatHora(hora)}` : "Agregar hora"}
                >
                  <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
                  <Text style={styles.horaBtnText}>
                    {hora ? formatHora(hora) : "Sin hora"}
                  </Text>
                </TouchableOpacity>
                {hora && (
                  <TouchableOpacity
                    onPress={() => setHora(null)}
                    style={styles.quitarHora}
                    accessibilityRole="button"
                    accessibilityLabel="Quitar hora"
                  >
                    <Ionicons name="close" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>
              {hora && (
                <>
                  <Text style={styles.label}>Duración (en el calendario)</Text>
                  <Chips
                    opciones={opcionesDuracion(duracion)}
                    valor={String(duracion)}
                    onCambiar={(v) => setDuracion(Number(v))}
                    color={colors.accent}
                  />
                </>
              )}
              <View style={styles.switchFila}>
                <Ionicons
                  name="notifications-outline"
                  size={18}
                  color={colors.textSecondary}
                />
                <Text style={styles.switchTexto}>Recordármelo</Text>
                <Switch
                  value={avisar}
                  onValueChange={setAvisar}
                  accessibilityLabel="Recordármelo con una notificación"
                />
              </View>
              {textoAviso && <Text style={styles.textoAviso}>{textoAviso}</Text>}
            </>
          )}

          {picker && (
            <DateTimePicker
              value={
                picker === "date"
                  ? fecha
                    ? aDate(fecha)
                    : new Date()
                  : (hora ?? new Date())
              }
              mode={picker}
              is24Hour={false}
              minimumDate={picker === "date" ? new Date() : undefined}
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onChange={onPicker}
            />
          )}

          <Boton
            titulo={
              editandoId
                ? "Guardar cambios"
                : fecha && fecha !== hoyStr
                  ? "Programar tarea"
                  : "Guardar tarea"
            }
            onPress={handleGuardar}
          />
          <Boton
            titulo="Cancelar"
            variante="texto"
            onPress={() => setModalVisible(false)}
          />
        </ScrollView>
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
  programadaFecha: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
  },
  completadaItem: { color: colors.textMuted, fontSize: 14, paddingVertical: 2 },
  nombre: {
    fontSize: 15,
    fontWeight: "500",
    color: colors.text,
    marginBottom: 4,
  },
  completada: { textDecorationLine: "line-through", color: colors.textMuted },
  tagRow: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" },
  tagSeparado: { marginLeft: 8 },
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

  horaFila: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  horaBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.input,
    borderRadius: 12,
    padding: 14,
  },
  horaBtnText: { color: colors.text, fontSize: 15 },
  quitarHora: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  switchFila: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  switchTexto: { flex: 1, color: colors.text, fontSize: 14 },
  textoAviso: { color: colors.textMuted, fontSize: 12, marginBottom: 12 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
