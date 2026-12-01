import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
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
import { guardarFoto } from "../../armario/imagenes";
import { analizarComida } from "../../comida/ia";
import { colors } from "../../constants/colors";
import { MOMENTOS, momentoPorHora, totalesDeItems } from "../../storage/comida";
import { Boton } from "../Boton";
import { BottomSheet } from "../BottomSheet";
import { Campo } from "../Campo";
import { COLOR_MACRO } from "./Tarjetas";

const cuyFoto = require("../../../assets/images/cuy/agua.jpg");
const PORCIONES = [0.5, 1, 1.5, 2];
const ITEM_VACIO = { nombre: "", porcion: "", calorias: 0, proteina: 0, carbohidratos: 0, grasa: 0, fibra: 0 };

/**
 * Hoja para registrar (o editar) una comida.
 * Pasos: opciones → (describir) → analizando → revisar → guardar.
 *
 * @param {boolean}  visible
 * @param {Function} onClose
 * @param {Function} onGuardar - recibe el borrador listo para storage/comida.js
 * @param {Object[]} recientes - comidas recientes para repetir con un toque
 * @param {number}   restante  - kcal que quedan hoy (contexto para el consejo)
 * @param {Object}   inicial   - registro existente para editar (salta a "revisar")
 */
export function RegistrarComida({ visible, onClose, onGuardar, recientes = [], restante, inicial }) {
  const [paso, setPaso] = useState(inicial ? "revisar" : "opciones");
  const [texto, setTexto] = useState("");
  const [borrador, setBorrador] = useState(
    inicial ? { ...inicial, items: inicial.items.map((i) => ({ ...i })) } : null,
  );
  const [editando, setEditando] = useState(null); // índice del item abierto
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function analizar({ uri, descripcion }) {
    setPaso("analizando");
    setError("");
    const momento = momentoPorHora();
    try {
      const r = await analizarComida({ uri, texto: descripcion, momento: MOMENTOS[momento].nombre, restante });
      if (!r.es_comida || !r.items?.length) {
        setError(r.consejo || "No encontré comida en la foto. Prueba con otra o descríbela.");
        setPaso(descripcion ? "texto" : "opciones");
        return;
      }
      setBorrador({
        nombre: r.nombre,
        items: r.items,
        momento,
        porcion: 1,
        foto: uri ?? null,
        fuente: uri ? "foto" : "texto",
        consejo: r.consejo,
        confianza: r.confianza,
      });
      setPaso("revisar");
    } catch (e) {
      setError(e.message);
      setPaso(descripcion ? "texto" : "opciones");
    }
  }

  async function elegirFoto(origen) {
    try {
      const opciones = { mediaTypes: ["images"], quality: 0.8 };
      let res;
      if (origen === "camara") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permiso requerido", "Necesitamos la cámara para fotografiar tu comida.");
          return;
        }
        res = await ImagePicker.launchCameraAsync(opciones);
      } else {
        if (Platform.OS !== "web") {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== "granted") {
            Alert.alert("Permiso requerido", "Necesitamos acceso a tu galería.");
            return;
          }
        }
        res = await ImagePicker.launchImageLibraryAsync(opciones);
      }
      if (res.canceled) return;
      await analizar({ uri: res.assets[0].uri });
    } catch (e) {
      setError(e.message);
      setPaso("opciones");
    }
  }

  function manual() {
    setBorrador({ nombre: "", items: [{ ...ITEM_VACIO }], momento: momentoPorHora(), porcion: 1, fuente: "manual" });
    setEditando(0);
    setPaso("revisar");
  }

  function repetir(r) {
    setBorrador({
      nombre: r.nombre,
      items: r.items.map((i) => ({ ...i })),
      momento: momentoPorHora(),
      porcion: r.porcion ?? 1,
      foto: r.foto,
      fuente: "reciente",
    });
    setPaso("revisar");
  }

  const set = (cambios) => setBorrador((b) => ({ ...b, ...cambios }));
  const setItem = (idx, cambios) =>
    setBorrador((b) => ({ ...b, items: b.items.map((it, i) => (i === idx ? { ...it, ...cambios } : it)) }));

  async function guardar() {
    setError("");
    if (!borrador.nombre?.trim()) return setError("Ponle un nombre a la comida.");
    const items = borrador.items.filter((i) => i.nombre?.trim());
    if (!items.length) return setError("Agrega al menos un alimento con nombre.");
    setGuardando(true);
    try {
      // La foto se copia a la carpeta de la app; en web no se guarda (pesaría
      // demasiado al sincronizar)
      let foto = borrador.foto ?? null;
      if (foto && !inicial && Platform.OS !== "web" && borrador.fuente === "foto") {
        foto = await guardarFoto(foto, `comida-${Date.now()}`, "comida");
      } else if (Platform.OS === "web") {
        foto = null;
      }
      await onGuardar({ ...borrador, items, foto });
    } catch (e) {
      setError(e.message);
      setGuardando(false);
    }
  }

  const titulo = {
    opciones: "Registrar comida",
    texto: "Describe tu comida",
    analizando: "Analizando…",
    revisar: inicial ? "Editar comida" : "Revisa y guarda",
  }[paso];

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo={titulo} style={{ maxHeight: "90%" }}>
      {paso === "opciones" ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.opciones}>
            <Opcion icono="camera" titulo="Foto" sub="La IA calcula todo" onPress={() => elegirFoto("camara")} />
            <Opcion icono="images" titulo="Galería" sub="Una foto que ya tomaste" onPress={() => elegirFoto("galeria")} />
          </View>
          <View style={styles.opciones}>
            <Opcion icono="chatbubble-ellipses" titulo="Describir" sub='"2 huevos y pan"' onPress={() => setPaso("texto")} />
            <Opcion icono="create" titulo="Manual" sub="Tú pones los datos" onPress={manual} />
          </View>
          {recientes.length ? <Text style={styles.subtitulo}>Repetir una reciente</Text> : null}
          {recientes.slice(0, 8).map((r) => (
            <TouchableOpacity key={r.id} style={styles.reciente} onPress={() => repetir(r)} accessibilityRole="button">
              <Ionicons name="refresh" size={16} color={colors.textSecondary} />
              <Text style={styles.recienteNombre} numberOfLines={1}>
                {r.nombre}
              </Text>
              <Text style={styles.recienteKcal}>{r.calorias} kcal</Text>
            </TouchableOpacity>
          ))}
          <Boton titulo="Cerrar" variante="texto" onPress={onClose} />
        </ScrollView>
      ) : null}

      {paso === "texto" ? (
        <View>
          <Campo
            value={texto}
            onChangeText={setTexto}
            placeholder="Ej: un plato de arroz con pollo, ensalada y una limonada"
            multiline
            maxLength={500}
            style={{ minHeight: 96, textAlignVertical: "top" }}
            error={error}
            autoFocus
          />
          <Boton titulo="Calcular con IA" onPress={() => texto.trim() && analizar({ descripcion: texto })} />
          <Boton titulo="Volver" variante="texto" onPress={() => setPaso("opciones")} />
        </View>
      ) : null}

      {paso === "analizando" ? (
        <View style={styles.analizando}>
          <Image source={cuyFoto} style={styles.cuyGrande} contentFit="cover" />
          <ActivityIndicator color={colors.text} />
          <Text style={styles.sub}>El cuy está mirando tu plato…</Text>
        </View>
      ) : null}

      {paso === "revisar" && borrador ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          {borrador.foto ? <Image source={{ uri: borrador.foto }} style={styles.foto} contentFit="cover" /> : null}
          {borrador.consejo ? (
            <View style={styles.consejo}>
              <Image source={cuyFoto} style={styles.cuyChico} contentFit="cover" />
              <Text style={styles.consejoTexto}>{borrador.consejo}</Text>
            </View>
          ) : null}
          {borrador.confianza === "baja" ? (
            <Text style={styles.aviso}>
              No estoy muy seguro de esta estimación. Revisa las porciones antes de guardar.
            </Text>
          ) : null}

          <Campo label="Nombre" value={borrador.nombre} onChangeText={(nombre) => set({ nombre })} maxLength={80} />

          <Text style={styles.subtitulo}>Momento</Text>
          <View style={styles.chips}>
            {Object.entries(MOMENTOS).map(([k, m]) => (
              <Chip key={k} activo={borrador.momento === k} texto={m.nombre} onPress={() => set({ momento: k })} />
            ))}
          </View>

          <Text style={styles.subtitulo}>Cuánto comiste</Text>
          <View style={styles.chips}>
            {PORCIONES.map((p) => (
              <Chip key={p} activo={borrador.porcion === p} texto={`${String(p).replace(".", ",")}×`} onPress={() => set({ porcion: p })} />
            ))}
          </View>

          <Totales items={borrador.items} porcion={borrador.porcion} />

          <Text style={styles.subtitulo}>Alimentos (toca para editar)</Text>
          {borrador.items.map((it, idx) =>
            editando === idx ? (
              <EditorItem
                key={idx}
                item={it}
                onCambiar={(c) => setItem(idx, c)}
                onListo={() => setEditando(null)}
                onBorrar={() => {
                  set({ items: borrador.items.filter((_, i) => i !== idx) });
                  setEditando(null);
                }}
              />
            ) : (
              <TouchableOpacity key={idx} style={styles.item} onPress={() => setEditando(idx)} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemNombre}>{it.nombre || "Sin nombre"}</Text>
                  <Text style={styles.sub}>
                    {it.porcion ? `${it.porcion} · ` : ""}P {Math.round(it.proteina)} · C {Math.round(it.carbohidratos)} · G {Math.round(it.grasa)}
                  </Text>
                </View>
                <Text style={styles.itemKcal}>{Math.round(it.calorias)} kcal</Text>
              </TouchableOpacity>
            ),
          )}
          <TouchableOpacity
            style={styles.agregarItem}
            onPress={() => {
              set({ items: [...borrador.items, { ...ITEM_VACIO }] });
              setEditando(borrador.items.length);
            }}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={18} color={colors.info} />
            <Text style={styles.agregarTexto}>Agregar alimento</Text>
          </TouchableOpacity>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Boton titulo={guardando ? "Guardando…" : "Guardar"} onPress={guardando ? undefined : guardar} />
          <Boton titulo="Cancelar" variante="texto" onPress={onClose} />
        </ScrollView>
      ) : null}
    </BottomSheet>
  );
}

function Opcion({ icono, titulo, sub, onPress }) {
  return (
    <TouchableOpacity style={styles.opcion} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${titulo}. ${sub}`}>
      <Ionicons name={icono} size={26} color={colors.text} />
      <Text style={styles.opcionTitulo}>{titulo}</Text>
      <Text style={styles.sub}>{sub}</Text>
    </TouchableOpacity>
  );
}

function Chip({ activo, texto, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.chip, activo && styles.chipActivo]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
    >
      <Text style={[styles.chipTexto, activo && styles.chipTextoActivo]}>{texto}</Text>
    </TouchableOpacity>
  );
}

function Totales({ items, porcion }) {
  const t = totalesDeItems(items, porcion);
  return (
    <View style={styles.totales}>
      <Dato valor={t.calorias} etiqueta="kcal" color={colors.text} />
      <Dato valor={t.proteina} etiqueta="proteína" color={COLOR_MACRO.proteina} />
      <Dato valor={t.carbohidratos} etiqueta="carbos" color={COLOR_MACRO.carbohidratos} />
      <Dato valor={t.grasa} etiqueta="grasa" color={COLOR_MACRO.grasa} />
    </View>
  );
}

function Dato({ valor, etiqueta, color }) {
  return (
    <View style={styles.dato}>
      <Text style={[styles.datoValor, { color }]}>{valor}</Text>
      <Text style={styles.sub}>{etiqueta}</Text>
    </View>
  );
}

const CAMPOS_NUM = [
  ["calorias", "kcal"],
  ["proteina", "Prot. g"],
  ["carbohidratos", "Carb. g"],
  ["grasa", "Grasa g"],
];

function EditorItem({ item, onCambiar, onListo, onBorrar }) {
  return (
    <View style={styles.editor}>
      <TextInput
        style={styles.input}
        value={item.nombre}
        onChangeText={(nombre) => onCambiar({ nombre })}
        placeholder="Alimento"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Nombre del alimento"
        maxLength={80}
      />
      <TextInput
        style={styles.input}
        value={item.porcion}
        onChangeText={(porcion) => onCambiar({ porcion })}
        placeholder="Porción (ej: 1 taza)"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Porción"
        maxLength={60}
      />
      <View style={styles.numeros}>
        {CAMPOS_NUM.map(([k, etiqueta]) => (
          <View key={k} style={{ flex: 1 }}>
            <Text style={styles.numEtiqueta}>{etiqueta}</Text>
            <TextInput
              style={styles.input}
              value={item[k] ? String(Math.round(item[k] * 10) / 10) : ""}
              onChangeText={(v) => onCambiar({ [k]: Number(v.replace(",", ".")) || 0 })}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={etiqueta}
              maxLength={6}
            />
          </View>
        ))}
      </View>
      <View style={styles.editorBotones}>
        <TouchableOpacity onPress={onBorrar} style={styles.enlace} accessibilityRole="button">
          <Text style={[styles.enlaceTexto, { color: colors.danger }]}>Quitar</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onListo} style={styles.enlace} accessibilityRole="button">
          <Text style={styles.enlaceTexto}>Listo</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  opciones: { flexDirection: "row", gap: 10, marginBottom: 10 },
  opcion: {
    flex: 1,
    backgroundColor: colors.input,
    borderRadius: 16,
    padding: 14,
    gap: 4,
    minHeight: 96,
    justifyContent: "center",
  },
  opcionTitulo: { color: colors.text, fontSize: 15, fontWeight: "700", marginTop: 4 },
  sub: { color: colors.textSecondary, fontSize: 12 },
  subtitulo: { color: colors.textSecondary, fontSize: 13, marginTop: 12, marginBottom: 8 },
  reciente: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 48,
  },
  recienteNombre: { color: colors.text, flex: 1, fontSize: 14 },
  recienteKcal: { color: colors.textSecondary, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13, marginBottom: 10 },
  aviso: { color: colors.warning, fontSize: 13, marginBottom: 8 },
  analizando: { alignItems: "center", gap: 14, paddingVertical: 30 },
  cuyGrande: { width: 96, height: 96, borderRadius: 24 },
  foto: { width: "100%", height: 180, borderRadius: 16, marginBottom: 12 },
  consejo: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    backgroundColor: colors.input,
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
  },
  cuyChico: { width: 40, height: 40, borderRadius: 12 },
  consejoTexto: { color: colors.text, fontSize: 13, lineHeight: 18, flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: colors.input, borderRadius: 10, paddingHorizontal: 14, minHeight: 40, justifyContent: "center" },
  chipActivo: { backgroundColor: colors.primary },
  chipTexto: { color: colors.text, fontWeight: "600" },
  chipTextoActivo: { color: colors.onPrimary },
  totales: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.input,
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
  },
  dato: { alignItems: "center", flex: 1 },
  datoValor: { fontSize: 18, fontWeight: "800" },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 52,
  },
  itemNombre: { color: colors.text, fontSize: 14, fontWeight: "600" },
  itemKcal: { color: colors.text, fontWeight: "700" },
  agregarItem: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48 },
  agregarTexto: { color: colors.info, fontWeight: "600" },
  editor: { backgroundColor: colors.input, borderRadius: 14, padding: 10, marginVertical: 6, gap: 6 },
  input: { backgroundColor: colors.card, color: colors.text, borderRadius: 10, padding: 10, fontSize: 14 },
  numeros: { flexDirection: "row", gap: 6 },
  numEtiqueta: { color: colors.textSecondary, fontSize: 11, marginBottom: 3 },
  editorBotones: { flexDirection: "row", justifyContent: "space-between" },
  enlace: { minHeight: 40, justifyContent: "center", paddingHorizontal: 8 },
  enlaceTexto: { color: colors.info, fontWeight: "600" },
});
