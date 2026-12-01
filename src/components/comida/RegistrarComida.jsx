import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  esBajaEnCarbos,
  limpiarItem,
  momentoSugerido,
  MOMENTOS,
  sumarItems,
} from "../../comida/calculos";
import { analizar } from "../../comida/ia";
import { colors } from "../../constants/colors";
import { Boton } from "../Boton";
import { BottomSheet } from "../BottomSheet";
import { Campo } from "../Campo";
import { Chips } from "../Chips";

const OPCIONES_MOMENTO = Object.entries(MOMENTOS).map(([valor, m]) => ({
  valor,
  texto: m.nombre,
  icono: m.icono,
}));

const itemVacio = () => ({
  nombre: "",
  porcion: "",
  calorias: 0,
  proteina: 0,
  carbohidratos: 0,
  grasa: 0,
});

/**
 * Hoja para registrar (o editar) una comida, como en BitePal:
 * 1. Elegir cómo: foto, galería, describirla, a mano o repetir una reciente.
 * 2. La IA la analiza (foto o texto).
 * 3. Revisar: se puede corregir TODO (nombre, porción, calorías, macros).
 *
 * @param {object|null} editando - comida existente; null = nueva
 * @param {Function} onGuardar   - recibe { momento, nombre, items, origen }
 */
export function RegistrarComida({
  visible,
  onCerrar,
  onGuardar,
  recientes,
  editando,
}) {
  const [paso, setPaso] = useState(editando ? "revisar" : "metodo");
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState("");
  const [nota, setNota] = useState("");
  const [origen, setOrigen] = useState(editando?.origen ?? "manual");
  const [nombre, setNombre] = useState(editando?.nombre ?? "");
  const [momento, setMomento] = useState(
    editando?.momento ?? momentoSugerido(),
  );
  const [items, setItems] = useState(editando?.items ?? []);
  const [guardando, setGuardando] = useState(false);

  async function conIA(entrada, nuevoOrigen) {
    setError("");
    setPaso("analizando");
    try {
      const r = await analizar(entrada);
      if (!r.esComida) {
        setError(
          "No reconocí comida ahí. Prueba con otra foto o descríbela con palabras.",
        );
        setPaso(entrada.uri ? "metodo" : "texto");
        return;
      }
      setItems(r.items);
      setNombre(r.nombre);
      setNota(r.nota);
      setOrigen(nuevoOrigen);
      setPaso("revisar");
    } catch (e) {
      setError(e.message || "No se pudo analizar.");
      setPaso(entrada.uri ? "metodo" : "texto");
    }
  }

  async function tomarFoto(desdeCamara) {
    try {
      const opciones = { mediaTypes: ["images"], quality: 0.8 };
      let res;
      if (desdeCamara) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert(
            "Permiso requerido",
            "Necesitamos la cámara para fotografiar tu comida.",
          );
          return;
        }
        res = await ImagePicker.launchCameraAsync(opciones);
      } else {
        if (Platform.OS !== "web") {
          const { status } =
            await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== "granted") {
            Alert.alert(
              "Permiso requerido",
              "Necesitamos acceso a tu galería.",
            );
            return;
          }
        }
        res = await ImagePicker.launchImageLibraryAsync(opciones);
      }
      if (res.canceled) return;
      const uri = res.assets[0].uri;
      setFoto(uri);
      await conIA({ uri, texto: texto || undefined }, "foto");
    } catch (e) {
      setError(e.message || "No se pudo abrir la cámara.");
    }
  }

  function repetir(comida) {
    setItems(comida.items);
    setNombre(comida.nombre);
    setOrigen("repetida");
    setPaso("revisar");
  }

  function editarItem(i, campo, valor) {
    setItems((prev) =>
      prev.map((it, j) => (j === i ? { ...it, [campo]: valor } : it)),
    );
  }

  async function guardar() {
    // Filas vacías (sin nombre y sin calorías) se ignoran
    const limpios = items
      .filter((i) => String(i.nombre ?? "").trim() || Number(i.calorias) > 0)
      .map(limpiarItem);
    if (limpios.length === 0) {
      setError("Agrega al menos un alimento.");
      return;
    }
    setGuardando(true);
    try {
      await onGuardar({ momento, nombre, items: limpios, origen });
    } catch (e) {
      setError(e.message);
      setGuardando(false);
    }
  }

  const totales = sumarItems(items.map(limpiarItem));
  const titulo = {
    metodo: "Registrar comida",
    texto: "Describe tu comida",
    analizando: "Analizando…",
    revisar: editando ? "Editar comida" : "Revisa y guarda",
  }[paso];

  return (
    <BottomSheet
      visible={visible}
      onClose={onCerrar}
      titulo={titulo}
      style={{ maxHeight: "92%" }}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {paso === "metodo" && (
          <View>
            <View style={styles.metodos}>
              <Metodo
                icono="camera"
                texto="Tomar foto"
                onPress={() => tomarFoto(true)}
                destacado
              />
              <Metodo
                icono="images"
                texto="Galería"
                onPress={() => tomarFoto(false)}
              />
              <Metodo
                icono="chatbubble-ellipses"
                texto="Describir"
                onPress={() => setPaso("texto")}
              />
              <Metodo
                icono="create"
                texto="A mano"
                onPress={() => {
                  setItems([itemVacio()]);
                  setOrigen("manual");
                  setPaso("revisar");
                }}
              />
            </View>
            <Text style={styles.ayuda}>
              Toma la foto desde arriba y con todo el plato visible. No hace
              falta pesar nada: después puedes corregir lo que la IA calcule.
            </Text>
            {recientes.length > 0 ? (
              <>
                <Text style={styles.subtitulo}>Repetir una reciente</Text>
                {recientes.map((r) => (
                  <TouchableOpacity
                    key={r.id}
                    style={styles.reciente}
                    onPress={() => repetir(r)}
                    accessibilityRole="button"
                    accessibilityLabel={`Repetir ${r.nombre}`}
                  >
                    <Text style={styles.recienteNombre} numberOfLines={1}>
                      {r.nombre}
                    </Text>
                    <Text style={styles.recienteKcal}>
                      {Math.round(sumarItems(r.items).calorias)} kcal
                    </Text>
                    <Ionicons
                      name="add-circle-outline"
                      size={20}
                      color={colors.success}
                    />
                  </TouchableOpacity>
                ))}
              </>
            ) : null}
            <Boton titulo="Cancelar" variante="texto" onPress={onCerrar} />
          </View>
        )}

        {paso === "texto" && (
          <View>
            <Campo
              placeholder="Ej: 2 arepas con queso, un huevo frito y un café con leche"
              value={texto}
              onChangeText={setTexto}
              multiline
              maxLength={500}
              style={{ minHeight: 90, textAlignVertical: "top" }}
            />
            <Boton
              titulo="Calcular con IA"
              onPress={() =>
                texto.trim()
                  ? conIA({ texto }, "texto")
                  : setError("Escribe qué comiste.")
              }
            />
            <Boton
              titulo="Volver"
              variante="texto"
              onPress={() => setPaso("metodo")}
            />
          </View>
        )}

        {paso === "analizando" && (
          <View style={styles.analizando}>
            {foto ? (
              <Image
                source={{ uri: foto }}
                style={styles.foto}
                contentFit="cover"
              />
            ) : null}
            <ActivityIndicator color={colors.success} size="large" />
            <Text style={styles.ayuda}>El cuy está contando calorías…</Text>
          </View>
        )}

        {paso === "revisar" && (
          <View>
            {foto && !editando ? (
              <Image
                source={{ uri: foto }}
                style={styles.fotoChica}
                contentFit="cover"
              />
            ) : null}
            <Campo
              label="Nombre"
              placeholder="Ej: Almuerzo casero"
              value={nombre}
              onChangeText={setNombre}
              maxLength={80}
            />
            <Chips
              opciones={OPCIONES_MOMENTO}
              valor={momento}
              onCambiar={setMomento}
            />

            <View style={styles.totales}>
              <Text style={styles.totalKcal}>
                {Math.round(totales.calorias)} kcal
              </Text>
              <Text style={styles.totalMacros}>
                P {Math.round(totales.proteina)} g · C{" "}
                {Math.round(totales.carbohidratos)} g · G{" "}
                {Math.round(totales.grasa)} g
              </Text>
              {esBajaEnCarbos(items) ? (
                <Text style={styles.badge}>Baja en carbos</Text>
              ) : null}
            </View>
            {nota ? <Text style={styles.nota}>🐹 {nota}</Text> : null}

            {items.map((it, i) => (
              <View key={i} style={styles.item}>
                <View style={styles.itemTop}>
                  <TextInput
                    style={[styles.input, styles.itemNombre]}
                    value={it.nombre}
                    onChangeText={(v) => editarItem(i, "nombre", v)}
                    placeholder="Alimento"
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel={`Alimento ${i + 1}`}
                  />
                  <TouchableOpacity
                    onPress={() =>
                      setItems((prev) => prev.filter((_, j) => j !== i))
                    }
                    style={styles.quitar}
                    accessibilityLabel={`Quitar ${it.nombre || "alimento"}`}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.input}
                  value={it.porcion}
                  onChangeText={(v) => editarItem(i, "porcion", v)}
                  placeholder="Porción (ej: 1 taza, 150 g)"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Porción"
                />
                <View style={styles.numeros}>
                  {[
                    ["calorias", "kcal"],
                    ["proteina", "Prot g"],
                    ["carbohidratos", "Carb g"],
                    ["grasa", "Grasa g"],
                  ].map(([campo, etiqueta]) => (
                    <View key={campo} style={styles.numero}>
                      <Text style={styles.numeroLabel}>{etiqueta}</Text>
                      <TextInput
                        style={[styles.input, styles.numeroInput]}
                        value={String(it[campo] ?? "")}
                        onChangeText={(v) =>
                          editarItem(i, campo, v.replace(",", "."))
                        }
                        keyboardType="decimal-pad"
                        accessibilityLabel={`${etiqueta} de ${it.nombre || "alimento"}`}
                      />
                    </View>
                  ))}
                </View>
              </View>
            ))}

            <TouchableOpacity
              style={styles.agregar}
              onPress={() => setItems((prev) => [...prev, itemVacio()])}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={18} color={colors.text} />
              <Text style={styles.agregarTexto}>Agregar alimento</Text>
            </TouchableOpacity>

            <Boton
              titulo={guardando ? "Guardando…" : "Guardar comida"}
              onPress={guardando ? undefined : guardar}
            />
            <Boton titulo="Cancelar" variante="texto" onPress={onCerrar} />
          </View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

function Metodo({ icono, texto, onPress, destacado }) {
  return (
    <TouchableOpacity
      style={[styles.metodo, destacado && styles.metodoDestacado]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={texto}
    >
      <Ionicons
        name={icono}
        size={26}
        color={destacado ? colors.onPrimary : colors.text}
      />
      <Text
        style={[styles.metodoTexto, destacado && { color: colors.onPrimary }]}
      >
        {texto}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  error: {
    color: colors.danger,
    backgroundColor: colors.danger + "18",
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    fontSize: 13,
  },
  metodos: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  metodo: {
    width: "47%",
    flexGrow: 1,
    backgroundColor: colors.input,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: "center",
    gap: 6,
  },
  metodoDestacado: { backgroundColor: colors.success },
  metodoTexto: { color: colors.text, fontWeight: "600" },
  ayuda: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
    textAlign: "center",
  },
  subtitulo: { color: colors.text, fontWeight: "600", marginBottom: 8 },
  reciente: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.input,
    borderRadius: 12,
    padding: 12,
    marginBottom: 6,
    minHeight: 48,
  },
  recienteNombre: { flex: 1, color: colors.text },
  recienteKcal: { color: colors.textSecondary, fontSize: 12 },
  analizando: { alignItems: "center", gap: 16, paddingVertical: 20 },
  foto: { width: 200, height: 200, borderRadius: 16 },
  fotoChica: { width: "100%", height: 140, borderRadius: 14, marginBottom: 8 },
  totales: {
    backgroundColor: colors.input,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    alignItems: "center",
  },
  totalKcal: { color: colors.text, fontSize: 24, fontWeight: "800" },
  totalMacros: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  badge: {
    marginTop: 6,
    color: colors.warning,
    fontSize: 11,
    fontWeight: "700",
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  nota: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 10,
    lineHeight: 17,
  },
  item: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  itemTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  itemNombre: { flex: 1, fontWeight: "600" },
  quitar: { padding: 10 },
  input: {
    backgroundColor: colors.input,
    color: colors.text,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
    fontSize: 14,
    minHeight: 40,
  },
  numeros: { flexDirection: "row", gap: 6 },
  numero: { flex: 1 },
  numeroLabel: { color: colors.textMuted, fontSize: 10, marginBottom: 2 },
  numeroInput: { textAlign: "center", paddingHorizontal: 4 },
  agregar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.textMuted,
    marginBottom: 14,
  },
  agregarTexto: { color: colors.text },
});
