import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { BottomSheet } from "../src/components/BottomSheet";
import { Boton } from "../src/components/Boton";
import { Campo } from "../src/components/Campo";
import { Chips } from "../src/components/Chips";
import { EstadoError } from "../src/components/EstadoError";
import { EstadoVacio } from "../src/components/EstadoVacio";
import { FilaMarcable } from "../src/components/FilaMarcable";
import { colors } from "../src/constants/colors.js";
import { espacio, radio, tipo } from "../src/constants/tema";
import { useListas } from "../src/hooks/useListas";
import { PLANTILLAS, TIPOS_LISTA } from "../src/storage/listas";
import { pedirPermisos } from "../src/storage/notificaciones";
import { formatHora } from "../src/utils/horas";

// "mañana 7:00 AM", "hoy 6:00 PM", "vie 12 dic 8:00 AM"
function textoRecordatorio(iso) {
  const d = new Date(iso);
  const hoy0 = new Date();
  hoy0.setHours(0, 0, 0, 0);
  const dia0 = new Date(d);
  dia0.setHours(0, 0, 0, 0);
  const dif = Math.round((dia0 - hoy0) / 86400000);
  const dia =
    dif === 0
      ? "hoy"
      : dif === 1
        ? "mañana"
        : d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short" });
  return `${dia} ${formatHora(d)}`;
}

// Atajos para el recordatorio (solo los que aún no pasaron)
function atajosRecordatorio() {
  const ahora = new Date();
  const a = (dias, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    d.setHours(h, m, 0, 0);
    return d;
  };
  const enUnaHora = new Date(ahora.getTime() + 60 * 60 * 1000);
  enUnaHora.setSeconds(0, 0);
  return [
    { texto: "En 1 hora", fecha: enUnaHora },
    { texto: "Hoy 6:00 PM", fecha: a(0, 18) },
    { texto: "Mañana 7:00 AM", fecha: a(1, 7) },
    { texto: "Sábado 9:00 AM", fecha: a((6 - ahora.getDay() + 7) % 7 || 7, 9) },
  ].filter((x) => x.fecha > ahora);
}

export default function ListasScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id: idParam } = useLocalSearchParams();
  const L = useListas();
  const [filtro, setFiltro] = useState("todas");
  const [abiertaId, setAbiertaId] = useState(null);
  const abierta = L.listas.find((l) => l.id === abiertaId) ?? null;

  // Hoja de nueva / editar lista
  const [hojaLista, setHojaLista] = useState(null); // null | "nueva" | "editar"
  const [nombre, setNombre] = useState("");
  const [tipoLista, setTipoLista] = useState("compras");
  const [itemsPlantilla, setItemsPlantilla] = useState([]);
  const [error, setError] = useState("");

  // Hoja del recordatorio
  const [hojaAviso, setHojaAviso] = useState(false);
  const [picker, setPicker] = useState(null); // null | "date" | "time"
  const [fechaElegida, setFechaElegida] = useState(new Date());

  // Hoja para editar un ítem
  const [itemEditando, setItemEditando] = useState(null);
  const [textoItem, setTextoItem] = useState("");

  // Campo de agregar ítems
  const [nuevoItem, setNuevoItem] = useState("");
  const inputRef = useRef(null);

  // ?id=... llega desde la notificación de una lista: la abre directo
  useEffect(() => {
    if (!idParam || L.cargando) return;
    if (L.listas.some((l) => l.id === idParam)) setAbiertaId(idParam);
    router.setParams({ id: undefined });
  }, [idParam, L.cargando, L.listas, router]);

  // El título de arriba dice qué lista está abierta
  useEffect(() => {
    navigation.setOptions({ title: abierta ? abierta.nombre : "Listas" });
  }, [navigation, abierta]);

  // Botón atrás de Android: con una lista abierta, primero vuelve a las listas
  useFocusEffect(
    useCallback(() => {
      if (!abiertaId) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        setAbiertaId(null);
        return true;
      });
      return () => sub.remove();
    }, [abiertaId]),
  );

  if (L.error && L.listas.length === 0) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <EstadoError
          mensaje="No se pudieron cargar tus listas. Siguen guardadas en el teléfono."
          onReintentar={L.reintentar}
        />
      </View>
    );
  }

  // ---------- acciones ----------
  // Ojo: `abierta?.` y no `abierta.` aunque solo se llamen con una lista
  // abierta. El React Compiler memoiza estas funciones leyendo sus
  // dependencias en cada render, y sin lista abierta `abierta` es null.

  function abrirNueva() {
    setNombre("");
    setTipoLista(filtro === "llevar" ? "llevar" : "compras");
    setItemsPlantilla([]);
    setError("");
    setHojaLista("nueva");
  }

  function usarPlantilla(p) {
    setNombre(p.nombre);
    setTipoLista(p.tipo);
    setItemsPlantilla(p.items);
    setError("");
  }

  function abrirEditarLista() {
    setNombre(abierta?.nombre);
    setTipoLista(abierta?.tipo);
    setError("");
    setHojaLista("editar");
  }

  async function guardarLista() {
    try {
      if (hojaLista === "editar") {
        await L.editar(abierta?.id, { nombre, tipo: tipoLista });
      } else {
        const nueva = await L.crear({ nombre, tipo: tipoLista, items: itemsPlantilla });
        setAbiertaId(nueva.id);
      }
      setHojaLista(null);
    } catch (e) {
      setError(e.message || "No se pudo guardar la lista");
    }
  }

  function confirmarBorrarLista() {
    Alert.alert("Borrar lista", `¿Borrar "${abierta?.nombre}" y todo lo que tiene?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Borrar",
        style: "destructive",
        onPress: async () => {
          const id = abierta?.id;
          setAbiertaId(null);
          await L.borrar(id);
        },
      },
    ]);
  }

  async function agregar() {
    if (!nuevoItem.trim()) return;
    await L.agregarItems(abierta?.id, nuevoItem);
    setNuevoItem("");
    inputRef.current?.focus();
  }

  function marcar(item) {
    if (!item.hecho)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    L.marcarItem(abierta?.id, item.id);
  }

  async function guardarItem() {
    try {
      await L.editarItem(abierta?.id, itemEditando?.id, textoItem);
      setItemEditando(null);
    } catch (e) {
      Alert.alert("Ups", e.message);
    }
  }

  async function ponerRecordatorio(fecha) {
    if (fecha <= new Date()) {
      Alert.alert("Esa hora ya pasó", "Elige una fecha y hora en el futuro.");
      return;
    }
    await L.fijarRecordatorio(abierta?.id, fecha);
    setHojaAviso(false);
    pedirPermisos();
  }

  function onPicker(event, elegida) {
    const modo = picker;
    setPicker(null);
    if (event.type !== "set" || !elegida) return;
    if (modo === "date") {
      const d = new Date(fechaElegida);
      d.setFullYear(elegida.getFullYear(), elegida.getMonth(), elegida.getDate());
      setFechaElegida(d);
      // En Android el selector es uno a la vez: después de la fecha, la hora
      setTimeout(() => setPicker("time"), Platform.OS === "android" ? 50 : 0);
    } else {
      const d = new Date(fechaElegida);
      d.setHours(elegida.getHours(), elegida.getMinutes(), 0, 0);
      setFechaElegida(d);
      ponerRecordatorio(d);
    }
  }

  function renderHojaLista() {
    return (
      <BottomSheet
        visible={hojaLista !== null}
        onClose={() => setHojaLista(null)}
        titulo={hojaLista === "editar" ? "Editar lista" : "Nueva lista"}
        style={styles.hoja}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          {hojaLista === "nueva" && (
            <>
              <Text style={styles.label}>Empieza con una plantilla (opcional)</Text>
              <View style={styles.atajos}>
                {PLANTILLAS.map((p) => (
                  <TouchableOpacity
                    key={p.nombre}
                    style={[styles.atajo, nombre === p.nombre && styles.atajoActivo]}
                    onPress={() => usarPlantilla(p)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name={TIPOS_LISTA[p.tipo].icono}
                      size={14}
                      color={nombre === p.nombre ? colors.onAccent : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.atajoTexto,
                        nombre === p.nombre && { color: colors.onAccent },
                      ]}
                    >
                      {p.nombre}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
          <Campo
            label="Nombre"
            placeholder="Ej: Mercado del sábado"
            value={nombre}
            onChangeText={(t) => {
              setNombre(t);
              if (error) setError("");
            }}
            error={error}
          />
          <Text style={styles.label}>Tipo</Text>
          <Chips
            opciones={Object.entries(TIPOS_LISTA).map(([valor, t]) => ({
              valor,
              texto: t.titulo,
              icono: t.icono,
            }))}
            valor={tipoLista}
            onCambiar={setTipoLista}
            color={colors.accent}
          />
          {hojaLista === "nueva" && itemsPlantilla.length > 0 && (
            <Text style={styles.plantillaPrevia}>
              Incluye: {itemsPlantilla.join(", ")}
            </Text>
          )}
          <Boton
            titulo={hojaLista === "editar" ? "Guardar cambios" : "Crear lista"}
            onPress={guardarLista}
          />
          <Boton titulo="Cancelar" variante="texto" onPress={() => setHojaLista(null)} />
        </ScrollView>
      </BottomSheet>
    );
  }

  // ---------- vista: una lista abierta ----------

  if (abierta) {
    const info = TIPOS_LISTA[abierta.tipo];
    const pendientes = abierta.items.filter((i) => !i.hecho);
    const hechos = abierta.items.filter((i) => i.hecho);
    const avisoVigente =
      abierta.recordatorio && new Date(abierta.recordatorio) > new Date();

    const fila = (item) => (
      <FilaMarcable
        key={item.id}
        completada={item.hecho}
        onPress={() => marcar(item)}
        onLongPress={() => {
          setItemEditando(item);
          setTextoItem(item.texto);
        }}
        etiqueta={item.texto}
        style={styles.filaItem}
        accionesLector={[
          {
            nombre: "editar",
            etiqueta: "Editar",
            onPress: () => {
              setItemEditando(item);
              setTextoItem(item.texto);
            },
          },
        ]}
        izquierda={
          <View style={[styles.check, item.hecho && styles.checkHecho]}>
            {item.hecho && <Ionicons name="checkmark" size={14} color={colors.onPrimary} />}
          </View>
        }
        acciones={
          <TouchableOpacity
            onPress={() => L.borrarItem(abierta.id, item.id)}
            style={styles.quitarItem}
            accessibilityRole="button"
            accessibilityLabel={`Quitar ${item.texto}`}
          >
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        }
      >
        <Text style={[styles.itemTexto, item.hecho && styles.tachado]}>{item.texto}</Text>
      </FilaMarcable>
    );

    return (
      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity
            style={styles.volver}
            onPress={() => setAbiertaId(null)}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-back" size={18} color={colors.textSecondary} />
            <Text style={styles.volverTexto}>Todas las listas</Text>
          </TouchableOpacity>

          <View style={styles.cabecera}>
            <Ionicons name={info.icono} size={22} color={colors.accent} />
            <Text style={styles.cabeceraTipo}>{info.titulo}</Text>
            <Text style={styles.cabeceraCuenta}>
              {hechos.length}/{abierta.items.length}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.aviso, avisoVigente && styles.avisoActivo]}
            onPress={() => {
              setFechaElegida(
                avisoVigente ? new Date(abierta.recordatorio) : new Date(),
              );
              setHojaAviso(true);
            }}
            accessibilityRole="button"
          >
            <Ionicons
              name={avisoVigente ? "notifications" : "notifications-outline"}
              size={18}
              color={avisoVigente ? colors.accent : colors.textSecondary}
            />
            <Text style={[styles.avisoTexto, avisoVigente && { color: colors.text }]}>
              {avisoVigente
                ? `Te recuerdo ${textoRecordatorio(abierta.recordatorio)}`
                : "Recordármelo..."}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.agregarFila}>
            <TextInput
              ref={inputRef}
              style={styles.agregarInput}
              placeholder={`¿Qué hay que ${info.verbo}? (${info.ejemplo})`}
              placeholderTextColor={colors.textMuted}
              value={nuevoItem}
              onChangeText={setNuevoItem}
              onSubmitEditing={agregar}
              submitBehavior="submit"
              returnKeyType="done"
              accessibilityLabel="Agregar a la lista"
            />
            <TouchableOpacity
              style={styles.agregarBtn}
              onPress={agregar}
              accessibilityRole="button"
              accessibilityLabel="Agregar"
            >
              <Ionicons name="add" size={22} color={colors.onAccent} />
            </TouchableOpacity>
          </View>
          <Text style={styles.pista}>
            Separa con comas para agregar varios · mantén para editar
          </Text>

          {abierta.items.length === 0 && (
            <EstadoVacio
              icono={info.icono}
              titulo="Lista vacía"
              subtitulo={`Escribe arriba lo que hay que ${info.verbo}`}
            />
          )}

          {pendientes.map(fila)}

          {hechos.length > 0 && (
            <>
              <Text style={styles.subtitulo}>
                {abierta.tipo === "compras" ? "En el carrito" : "Ya empacado"} ·{" "}
                {hechos.length}
              </Text>
              {hechos.map(fila)}
            </>
          )}

          <View style={styles.accionesLista}>
            {hechos.length > 0 && (
              <>
                <BotonChico
                  icono="refresh-outline"
                  texto="Desmarcar todo"
                  onPress={() => L.desmarcarTodo(abierta.id)}
                />
                <BotonChico
                  icono="trash-bin-outline"
                  texto="Quitar marcados"
                  onPress={() => L.borrarMarcados(abierta.id)}
                />
              </>
            )}
            <BotonChico icono="create-outline" texto="Editar lista" onPress={abrirEditarLista} />
            <BotonChico
              icono="trash-outline"
              texto="Borrar lista"
              color={colors.danger}
              onPress={confirmarBorrarLista}
            />
          </View>
        </ScrollView>

        {/* Recordatorio */}
        <BottomSheet
          visible={hojaAviso}
          onClose={() => setHojaAviso(false)}
          titulo="¿Cuándo te lo recuerdo?"
        >
          <View style={styles.atajos}>
            {atajosRecordatorio().map((a) => (
              <TouchableOpacity
                key={a.texto}
                style={styles.atajo}
                onPress={() => ponerRecordatorio(a.fecha)}
                accessibilityRole="button"
              >
                <Text style={styles.atajoTexto}>{a.texto}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Boton titulo="Elegir fecha y hora" onPress={() => setPicker("date")} />
          {picker && (
            <DateTimePicker
              value={fechaElegida}
              mode={picker}
              is24Hour={false}
              minimumDate={picker === "date" ? new Date() : undefined}
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onChange={onPicker}
            />
          )}
          {avisoVigente && (
            <Boton
              titulo="Quitar recordatorio"
              variante="texto"
              onPress={async () => {
                await L.fijarRecordatorio(abierta.id, null);
                setHojaAviso(false);
              }}
            />
          )}
          <Boton titulo="Cancelar" variante="texto" onPress={() => setHojaAviso(false)} />
        </BottomSheet>

        {/* Editar un ítem */}
        <BottomSheet
          visible={!!itemEditando}
          onClose={() => setItemEditando(null)}
          titulo="Editar"
        >
          <Campo value={textoItem} onChangeText={setTextoItem} autoFocus />
          <Boton titulo="Guardar" onPress={guardarItem} />
          <Boton titulo="Cancelar" variante="texto" onPress={() => setItemEditando(null)} />
        </BottomSheet>

        {renderHojaLista()}
      </View>
    );
  }

  // ---------- vista: todas las listas ----------

  const visibles = L.listas.filter((l) => filtro === "todas" || l.tipo === filtro);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chips
          opciones={[
            { valor: "todas", texto: "Todas" },
            ...Object.entries(TIPOS_LISTA).map(([valor, t]) => ({
              valor,
              texto: t.titulo,
              icono: t.icono,
            })),
          ]}
          valor={filtro}
          onCambiar={setFiltro}
          color={colors.accent}
        />

        {visibles.length === 0 && !L.cargando && (
          <EstadoVacio
            icono={filtro === "llevar" ? "bag-handle-outline" : "cart-outline"}
            titulo="Sin listas todavía"
            subtitulo="Lo del mercado, lo que llevas al gym o al viaje"
          />
        )}

        {visibles.map((l) => {
          const info = TIPOS_LISTA[l.tipo];
          const total = l.items.length;
          const hechos = l.items.filter((i) => i.hecho).length;
          const aviso = l.recordatorio && new Date(l.recordatorio) > new Date();
          return (
            <TouchableOpacity
              key={l.id}
              style={styles.tarjeta}
              onPress={() => setAbiertaId(l.id)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${l.nombre}, ${hechos} de ${total}`}
            >
              <View style={styles.tarjetaIcono}>
                <Ionicons name={info.icono} size={20} color={colors.text} />
              </View>
              <View style={styles.tarjetaInfo}>
                <Text style={styles.tarjetaNombre}>{l.nombre}</Text>
                <Text style={styles.tarjetaMeta}>
                  {total === 0
                    ? "Vacía"
                    : hechos === total
                      ? `Todo listo ✓ (${total})`
                      : `Faltan ${total - hechos} de ${total}`}
                  {aviso ? `  ·  🔔 ${textoRecordatorio(l.recordatorio)}` : ""}
                </Text>
                {total > 0 && (
                  <View style={styles.barra}>
                    <View
                      style={[styles.relleno, { width: `${(hechos / total) * 100}%` }]}
                    />
                  </View>
                )}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={abrirNueva} accessibilityRole="button">
        <Ionicons name="add" size={22} color={colors.background} />
        <Text style={styles.fabText}>Nueva lista</Text>
      </TouchableOpacity>

      {renderHojaLista()}
    </View>
  );
}

function BotonChico({ icono, texto, onPress, color = colors.textSecondary }) {
  return (
    <TouchableOpacity
      style={styles.botonChico}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name={icono} size={16} color={color} />
      <Text style={[styles.botonChicoTexto, { color }]}>{texto}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centrado: { justifyContent: "center" },
  content: { padding: espacio.lg, paddingBottom: 110 },

  tarjeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: 14,
    marginBottom: 10,
  },
  tarjetaIcono: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  tarjetaInfo: { flex: 1 },
  tarjetaNombre: { ...tipo.subtitulo, color: colors.text },
  tarjetaMeta: { ...tipo.pie, color: colors.textSecondary, marginTop: 2 },
  barra: {
    height: 4,
    backgroundColor: colors.input,
    borderRadius: 2,
    overflow: "hidden",
    marginTop: 8,
  },
  relleno: { height: "100%", backgroundColor: colors.accent },

  volver: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36 },
  volverTexto: { ...tipo.cuerpo, color: colors.textSecondary },
  cabecera: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    marginVertical: espacio.sm,
  },
  cabeceraTipo: { ...tipo.subtitulo, color: colors.text, flex: 1 },
  cabeceraCuenta: { ...tipo.subtitulo, color: colors.accent },

  aviso: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: 14,
    marginBottom: espacio.md,
    borderWidth: 1,
    borderColor: "transparent",
  },
  avisoActivo: { borderColor: colors.accent + "66" },
  avisoTexto: { ...tipo.cuerpo, color: colors.textSecondary, flex: 1 },

  agregarFila: { flexDirection: "row", gap: espacio.sm, alignItems: "center" },
  agregarInput: {
    flex: 1,
    backgroundColor: colors.input,
    color: colors.text,
    borderRadius: radio.control,
    padding: 14,
    fontSize: 15,
  },
  agregarBtn: {
    width: 48,
    height: 48,
    borderRadius: radio.control,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  pista: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 6,
    marginBottom: espacio.md,
    textAlign: "center",
  },
  subtitulo: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginTop: espacio.md,
    marginBottom: espacio.sm,
  },

  filaItem: { paddingVertical: 14, paddingLeft: 12 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  checkHecho: { backgroundColor: colors.success, borderColor: colors.success },
  itemTexto: { fontSize: 15, color: colors.text },
  tachado: { textDecorationLine: "line-through", color: colors.textMuted },
  quitarItem: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },

  accionesLista: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: espacio.sm,
    marginTop: espacio.xl,
  },
  botonChico: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radio.pastilla,
    backgroundColor: colors.card,
  },
  botonChicoTexto: { ...tipo.pie, fontWeight: "600" },

  atajos: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: espacio.sm,
    marginBottom: espacio.md,
  },
  atajo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radio.pastilla,
    backgroundColor: colors.input,
  },
  atajoActivo: { backgroundColor: colors.accent },
  atajoTexto: { ...tipo.cuerpo, color: colors.text },

  hoja: { maxHeight: "85%" },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: 8, marginTop: 4 },
  plantillaPrevia: { ...tipo.pie, color: colors.textSecondary, marginBottom: espacio.md },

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
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
