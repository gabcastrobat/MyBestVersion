import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BottomSheet } from "../src/components/BottomSheet";
import { Boton } from "../src/components/Boton";
import { Campo } from "../src/components/Campo";
import { Chips } from "../src/components/Chips";
import { Contadores } from "../src/components/Contadores";
import { EstadoError } from "../src/components/EstadoError";
import { FilaMarcable } from "../src/components/FilaMarcable";
import { colors } from "../src/constants/colors.js";
import { espacio, radio, tipo } from "../src/constants/tema";
import { useMiDia } from "../src/hooks/useMiDia";
import { pedirPermisos } from "../src/storage/notificaciones";
import { itemsDelDia } from "../src/storage/miDia";
import { hoy, sumarDias } from "../src/utils/fechas";
import { formatHora, horaADate, minutosDelDia } from "../src/utils/horas";

// Cosas cortas del día a día: tocar una la pone en el formulario
const SUGERENCIAS = [
  { nombre: "Tender la cama", icono: "bed-outline" },
  { nombre: "Desayunar", icono: "cafe-outline" },
  { nombre: "Lavarme los dientes", icono: "sparkles-outline" },
  { nombre: "Ducharme", icono: "rainy-outline" },
  { nombre: "Tomar agua", icono: "water-outline" },
  { nombre: "Almorzar", icono: "restaurant-outline" },
  { nombre: "Cenar", icono: "pizza-outline" },
  { nombre: "Tomar vitaminas", icono: "medkit-outline" },
  { nombre: "Caminar 10 min", icono: "walk-outline" },
  { nombre: "Ordenar el cuarto", icono: "home-outline" },
  { nombre: "Preparar ropa de mañana", icono: "shirt-outline" },
  { nombre: "Leer 10 min", icono: "book-outline" },
];

// Rutina para arrancar de cero (con hora pero sin avisos: se activan editando)
const RUTINA_BASE = [
  { nombre: "Tender la cama", icono: "bed-outline", hora: "6:30 AM" },
  { nombre: "Lavarme los dientes", icono: "sparkles-outline", hora: "6:40 AM" },
  { nombre: "Desayunar", icono: "cafe-outline", hora: "7:00 AM" },
  { nombre: "Almorzar", icono: "restaurant-outline", hora: "12:30 PM" },
  { nombre: "Cenar", icono: "pizza-outline", hora: "7:30 PM" },
  { nombre: "Preparar ropa de mañana", icono: "shirt-outline", hora: "9:30 PM" },
].map((i) => ({ ...i, avisar: false }));

const ICONOS = [
  "ellipse-outline",
  "bed-outline",
  "cafe-outline",
  "restaurant-outline",
  "water-outline",
  "sparkles-outline",
  "medkit-outline",
  "walk-outline",
  "home-outline",
  "shirt-outline",
  "book-outline",
  "car-outline",
  "call-outline",
  "moon-outline",
];

// Bloques del día según la hora (lo que no tiene hora va al final)
const MOMENTOS = [
  { id: "manana", titulo: "En la mañana", icono: "partly-sunny-outline" },
  { id: "tarde", titulo: "En la tarde", icono: "sunny-outline" },
  { id: "noche", titulo: "En la noche", icono: "moon-outline" },
  { id: "libre", titulo: "Cuando puedas", icono: "time-outline" },
];

function momentoDe(item) {
  if (!item.hora) return "libre";
  const min = minutosDelDia(item.hora);
  if (min < 12 * 60) return "manana";
  if (min < 18 * 60) return "tarde";
  return "noche";
}

function agrupar(items) {
  const ordenados = [...items].sort(
    (a, b) => minutosDelDia(a.hora) - minutosDelDia(b.hora),
  );
  return MOMENTOS.map((m) => ({
    ...m,
    items: ordenados.filter((it) => momentoDe(it) === m.id),
  })).filter((g) => g.items.length > 0);
}

function etiquetaFecha(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  const texto = new Date(a, m - 1, d).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  // "jueves, 3 de diciembre" → "Jueves, 3 de diciembre"
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export default function MiDiaScreen() {
  const { datos, error: errorCarga, reintentar, agregar, agregarVarios, editar, borrar, marcar } =
    useMiDia();
  const [dia, setDia] = useState("hoy"); // "hoy" | "manana"
  const fecha = dia === "hoy" ? hoy() : sumarDias(hoy(), 1);
  const esHoy = dia === "hoy";

  // Formulario (crear / editar)
  const [hoja, setHoja] = useState(false);
  const [editando, setEditando] = useState(null); // ítem o null
  const [nombre, setNombre] = useState("");
  const [icono, setIcono] = useState(ICONOS[0]);
  const [hora, setHora] = useState(null); // Date o null
  const [avisar, setAvisar] = useState(true);
  const [diario, setDiario] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const [error, setError] = useState("");

  if (errorCarga && !datos) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <EstadoError
          mensaje="No se pudo cargar tu día. Sigue guardado en el teléfono."
          onReintentar={reintentar}
        />
      </View>
    );
  }
  if (!datos) return <View style={styles.container} />;

  const items = itemsDelDia(datos, fecha);
  const hechos = items.filter((i) => i.hecho).length;
  const grupos = agrupar(items);
  const vacio = datos.rutina.length === 0 && items.length === 0;

  function abrirNuevo(sugerencia) {
    setEditando(null);
    setNombre(sugerencia?.nombre ?? "");
    setIcono(sugerencia?.icono ?? ICONOS[0]);
    setHora(null);
    setAvisar(true);
    setDiario(true);
    setError("");
    setHoja(true);
  }

  function abrirEdicion(item) {
    Haptics.selectionAsync().catch(() => {});
    setEditando(item);
    setNombre(item.nombre);
    setIcono(item.icono);
    setHora(item.hora ? horaADate(item.hora) : null);
    setAvisar(item.hora ? !!item.avisar : true);
    setDiario(item.diario);
    setError("");
    setHoja(true);
  }

  async function guardar() {
    if (!nombre.trim()) {
      setError("Escribe qué vas a hacer");
      return;
    }
    const item = { nombre, icono, hora: hora ? formatHora(hora) : null, avisar };
    try {
      if (editando) await editar(editando.id, item, { diario, fecha });
      else await agregar(item, { diario, fecha });
      setHoja(false);
      if (item.hora && avisar) pedirPermisos();
    } catch (e) {
      setError(e.message || "No se pudo guardar");
    }
  }

  function confirmarBorrar() {
    const item = editando;
    Alert.alert(
      "Quitar del día",
      item.diario
        ? `"${item.nombre}" se quita de tu rutina de todos los días.`
        : `¿Quitar "${item.nombre}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Quitar",
          style: "destructive",
          onPress: async () => {
            await borrar(item.id);
            setHoja(false);
          },
        },
      ],
    );
  }

  function tocar(item) {
    // Lo de mañana todavía no se marca: tocar = editar
    if (!esHoy) return abrirEdicion(item);
    if (!item.hecho)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    marcar(item.id, fecha);
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chips
          opciones={[
            { valor: "hoy", texto: "Hoy", icono: "today-outline" },
            { valor: "manana", texto: "Mañana", icono: "arrow-forward-circle-outline" },
          ]}
          valor={dia}
          onCambiar={setDia}
          color={colors.accent}
        />
        <Text style={styles.fecha}>{etiquetaFecha(fecha)}</Text>

        {vacio ? (
          <View style={styles.vacio}>
            <Ionicons name="sunny-outline" size={44} color={colors.accent} />
            <Text style={styles.vacioTitulo}>Arma el guion de tu día</Text>
            <Text style={styles.vacioSub}>
              Cosas cortas que quieres hacer cada día: tender la cama, desayunar,
              tomar agua... Marcarlas te da ese empujón de &quot;ya voy avanzando&quot;.
            </Text>
            <Boton
              titulo="Usar una rutina base"
              onPress={() => agregarVarios(RUTINA_BASE)}
              style={styles.vacioBoton}
            />
            <Text style={styles.vacioPie}>
              Luego cambias horas, quitas o agregas lo que quieras.
            </Text>
          </View>
        ) : (
          <>
            {esHoy && items.length > 0 && (
              <View style={styles.contadores}>
                <Contadores
                  titulo="Mi día"
                  pendientes={items.length - hechos}
                  completadas={hechos}
                />
              </View>
            )}
            {esHoy && items.length > 0 && hechos === items.length && (
              <Text style={styles.completo}>¡Día completo! 🎉</Text>
            )}
            {!esHoy && (
              <Text style={styles.pista}>
                Planea mañana: agrega lo que toca solo ese día. Tu rutina diaria ya
                aparece.
              </Text>
            )}
            {esHoy && items.length > 0 && (
              <Text style={styles.pista}>Toca para marcar · mantén para editar</Text>
            )}

            {grupos.map((g) => (
              <View key={g.id}>
                <View style={styles.seccion}>
                  <Ionicons name={g.icono} size={16} color={colors.textSecondary} />
                  <Text style={styles.seccionTitulo}>{g.titulo}</Text>
                  {esHoy && (
                    <Text style={styles.seccionCuenta}>
                      {g.items.filter((i) => i.hecho).length}/{g.items.length}
                    </Text>
                  )}
                </View>
                {g.items.map((item) => (
                  <FilaMarcable
                    key={item.id}
                    completada={esHoy && item.hecho}
                    onPress={() => tocar(item)}
                    onLongPress={() => abrirEdicion(item)}
                    etiqueta={`${item.nombre}${item.hora ? `, ${item.hora}` : ""}`}
                    accionesLector={[
                      { nombre: "editar", etiqueta: "Editar", onPress: () => abrirEdicion(item) },
                    ]}
                    style={styles.fila}
                    izquierda={
                      <View
                        style={[
                          styles.icono,
                          esHoy && item.hecho && styles.iconoHecho,
                        ]}
                      >
                        <Ionicons
                          name={esHoy && item.hecho ? "checkmark" : item.icono}
                          size={18}
                          color={esHoy && item.hecho ? colors.onPrimary : colors.text}
                        />
                      </View>
                    }
                  >
                    <Text
                      style={[styles.nombre, esHoy && item.hecho && styles.tachado]}
                    >
                      {item.nombre}
                    </Text>
                    <View style={styles.metaFila}>
                      {item.hora ? (
                        <Text style={styles.meta}>
                          {item.hora}
                          {item.avisar ? "  🔔" : ""}
                        </Text>
                      ) : null}
                      <Text style={styles.meta}>
                        {item.diario ? "Todos los días" : esHoy ? "Solo hoy" : "Solo mañana"}
                      </Text>
                    </View>
                  </FilaMarcable>
                ))}
              </View>
            ))}
          </>
        )}

        {/* Sugerencias rápidas: tocar una abre el formulario lleno */}
        <Text style={styles.sugerenciasTitulo}>Ideas rápidas</Text>
        <View style={styles.sugerencias}>
          {SUGERENCIAS.filter(
            (s) => !items.some((i) => i.nombre.toLowerCase() === s.nombre.toLowerCase()),
          ).map((s) => (
            <TouchableOpacity
              key={s.nombre}
              style={styles.sugerencia}
              onPress={() => abrirNuevo(s)}
              accessibilityRole="button"
              accessibilityLabel={`Agregar ${s.nombre}`}
            >
              <Ionicons name={s.icono} size={14} color={colors.textSecondary} />
              <Text style={styles.sugerenciaTexto}>{s.nombre}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => abrirNuevo()}
        accessibilityRole="button"
      >
        <Ionicons name="add" size={22} color={colors.background} />
        <Text style={styles.fabText}>Agregar al día</Text>
      </TouchableOpacity>

      <BottomSheet
        visible={hoja}
        onClose={() => setHoja(false)}
        titulo={editando ? "Editar" : "Agregar al día"}
        style={styles.hoja}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          <Campo
            placeholder="Ej: Tender la cama"
            value={nombre}
            onChangeText={(t) => {
              setNombre(t);
              if (error) setError("");
            }}
            error={error}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.iconos}
            keyboardShouldPersistTaps="handled"
          >
            {ICONOS.map((ic) => (
              <TouchableOpacity
                key={ic}
                style={[styles.iconoOpcion, icono === ic && styles.iconoOpcionActiva]}
                onPress={() => setIcono(ic)}
                accessibilityRole="radio"
                accessibilityState={{ selected: icono === ic }}
                accessibilityLabel={`Icono ${ic.replace("-outline", "")}`}
              >
                <Ionicons
                  name={ic}
                  size={20}
                  color={icono === ic ? colors.onAccent : colors.textSecondary}
                />
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>Hora (opcional)</Text>
          <View style={styles.horaRow}>
            <TouchableOpacity
              style={styles.horaBtn}
              onPress={() => setShowPicker(true)}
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
          {showPicker && (
            <DateTimePicker
              value={hora ?? new Date()}
              mode="time"
              is24Hour={false}
              display="spinner"
              onChange={(event, elegida) => {
                setShowPicker(false);
                // "set" = confirmó; "dismissed" = canceló
                if (event.type === "set" && elegida) setHora(elegida);
              }}
            />
          )}
          {hora && (
            <View style={styles.switchFila}>
              <Ionicons name="notifications-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.switchTexto}>Avisarme a esa hora</Text>
              <Switch
                value={avisar}
                onValueChange={setAvisar}
                trackColor={{ true: colors.accent, false: colors.input }}
                thumbColor={colors.text}
                accessibilityLabel="Avisarme a esa hora"
              />
            </View>
          )}

          <Text style={styles.label}>¿Cuándo?</Text>
          <Chips
            opciones={[
              { valor: "diario", texto: "Todos los días", icono: "repeat-outline" },
              {
                valor: "uno",
                texto: esHoy ? "Solo hoy" : "Solo mañana",
                icono: "calendar-outline",
              },
            ]}
            valor={diario ? "diario" : "uno"}
            onCambiar={(v) => setDiario(v === "diario")}
            color={colors.accent}
          />

          <Boton titulo={editando ? "Guardar cambios" : "Agregar"} onPress={guardar} />
          {editando && (
            <Boton titulo="Quitar del día" variante="texto" onPress={confirmarBorrar} />
          )}
          <Boton titulo="Cancelar" variante="texto" onPress={() => setHoja(false)} />
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centrado: { justifyContent: "center" },
  content: { padding: espacio.lg, paddingBottom: 110 },
  fecha: {
    ...tipo.titulo,
    color: colors.text,
    marginBottom: espacio.md,
  },
  contadores: { marginHorizontal: -16, marginTop: -16, marginBottom: espacio.md },
  completo: {
    ...tipo.subtitulo,
    color: colors.success,
    textAlign: "center",
    marginBottom: espacio.sm,
  },
  pista: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 10,
    textAlign: "center",
  },

  seccion: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    marginTop: espacio.md,
    marginBottom: espacio.sm,
  },
  seccionTitulo: { ...tipo.subtitulo, color: colors.text, flex: 1 },
  seccionCuenta: { ...tipo.pie, color: colors.textSecondary },

  fila: { paddingVertical: 12, paddingHorizontal: 12, gap: 12 },
  icono: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  iconoHecho: { backgroundColor: colors.success },
  nombre: { fontSize: 15, fontWeight: "500", color: colors.text },
  tachado: { textDecorationLine: "line-through", color: colors.textMuted },
  metaFila: { flexDirection: "row", gap: espacio.md, marginTop: 2 },
  meta: { ...tipo.pie, color: colors.textSecondary },

  vacio: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.xl,
    alignItems: "center",
    gap: espacio.sm,
  },
  vacioTitulo: { ...tipo.titulo, color: colors.text },
  vacioSub: { ...tipo.cuerpo, color: colors.textSecondary, textAlign: "center" },
  vacioBoton: { alignSelf: "stretch", marginTop: espacio.sm },
  vacioPie: { ...tipo.pie, color: colors.textMuted, textAlign: "center" },

  sugerenciasTitulo: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginTop: espacio.xl,
    marginBottom: espacio.sm,
  },
  sugerencias: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm },
  sugerencia: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radio.pastilla,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  sugerenciaTexto: { ...tipo.pie, color: colors.textSecondary },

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

  hoja: { maxHeight: "85%" },
  iconos: { gap: espacio.sm, paddingBottom: espacio.md },
  iconoOpcion: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  iconoOpcionActiva: { backgroundColor: colors.accent },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: 8, marginTop: 4 },
  horaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  horaBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.input,
    borderRadius: radio.control,
    padding: 14,
  },
  horaBtnText: { color: colors.text, fontSize: 15 },
  quitarHora: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  switchFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  switchTexto: { flex: 1, color: colors.text, fontSize: 14 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
