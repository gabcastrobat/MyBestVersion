import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Boton } from "../src/components/Boton";
import { Campo } from "../src/components/Campo";
import { Chips } from "../src/components/Chips";
import { colors } from "../src/constants/colors";
import { espacio, radio, tipo } from "../src/constants/tema";
import { persiste } from "../src/cortes/guardado";
import { useCortes } from "../src/hooks/useCortes";

// Probador de cortes: selfie → la IA lee tu rostro y te recomienda cortes →
// tocas uno (o escribes el que quieras) y ves una foto tuya con ese corte.

const FORMAS = {
  ovalado: { nombre: "Ovalado", icono: "ellipse-outline" },
  redondo: { nombre: "Redondo", icono: "radio-button-off-outline" },
  cuadrado: { nombre: "Cuadrado", icono: "square-outline" },
  rectangular: { nombre: "Rectangular", icono: "tablet-portrait-outline" },
  corazon: { nombre: "Corazón", icono: "heart-outline" },
  diamante: { nombre: "Diamante", icono: "diamond-outline" },
  triangular: { nombre: "Triangular", icono: "triangle-outline" },
};

const LARGOS = [
  { valor: "", texto: "Cualquiera" },
  { valor: "corto", texto: "Corto" },
  { valor: "medio", texto: "Medio" },
  { valor: "largo", texto: "Largo" },
];

// Ideas rápidas para el campo libre
const IDEAS = [
  "Degradado bajo",
  "Rapado",
  "Mullet moderno",
  "Buzz cut",
  "Bob",
  "Capas largas",
  "Rizos definidos",
  "Con flequillo",
];

function cargarSharing() {
  try {
    return require("expo-sharing");
  } catch {
    return null;
  }
}

async function compartir(uri) {
  const sharing = cargarSharing();
  if (!sharing || !(await sharing.isAvailableAsync().catch(() => false))) {
    Alert.alert("No disponible", "Este teléfono no puede compartir la imagen.");
    return;
  }
  await sharing.shareAsync(uri, { dialogTitle: "Compartir mi nuevo corte" });
}

export default function CortesScreen() {
  const c = useCortes();
  const [pedido, setPedido] = useState("");
  const [largo, setLargo] = useState("");
  const [viendo, setViendo] = useState(null); // prueba abierta en grande

  async function tomarFoto(desdeCamara) {
    try {
      const opciones = {
        mediaTypes: ["images"],
        quality: 0.9,
        allowsEditing: true,
        aspect: [3, 4],
      };
      let res;
      if (desdeCamara) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permiso requerido", "Necesitamos la cámara para tomar tu selfie.");
          return;
        }
        res = await ImagePicker.launchCameraAsync({
          ...opciones,
          cameraType: ImagePicker.CameraType.front,
        });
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
      await c.usarFoto(res.assets[0].uri);
    } catch (e) {
      Alert.alert("Ups", e.message || "No se pudo abrir la cámara.");
    }
  }

  function cambiarFoto() {
    const elegir = () =>
      Alert.alert("Nueva foto", "¿De dónde la sacamos?", [
        { text: "Cámara", onPress: () => tomarFoto(true) },
        { text: "Galería", onPress: () => tomarFoto(false) },
        { text: "Cancelar", style: "cancel" },
      ]);
    if (c.pruebas.length === 0) return elegir();
    Alert.alert(
      "¿Cambiar la foto?",
      "Tus pruebas de cortes son con esta foto: se van a borrar.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Cambiar", style: "destructive", onPress: elegir },
      ],
    );
  }

  async function probar(corte, detalle) {
    const prueba = await c.probar(corte, detalle);
    if (prueba) setViendo(prueba);
  }

  function borrarTodo() {
    Alert.alert(
      "¿Borrar todo?",
      "Se borran tu selfie, el análisis y todas las pruebas de este teléfono.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Borrar", style: "destructive", onPress: c.borrarTodo },
      ],
    );
  }

  if (c.cargando) {
    return (
      <View style={[styles.container, styles.centro]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  // ─── Sin foto: explicación y botones ───
  if (!c.foto) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.heroIcono}>
            <Ionicons name="cut-outline" size={34} color={colors.onAccent} />
          </View>
          <Text style={styles.heroTitulo}>¿Cómo te verías con otro corte?</Text>
          <Text style={styles.heroTexto}>
            Tómate una selfie: la IA lee la forma de tu cara, te dice qué cortes te
            favorecen y te muestra cómo te verías con el que elijas.
          </Text>
        </View>

        <View style={styles.tarjeta}>
          <Text style={styles.seccionMini}>PARA QUE SALGA BIEN</Text>
          {[
            ["person-outline", "De frente y solo tú en la foto"],
            ["sunny-outline", "Buena luz, sin sombras fuertes en la cara"],
            ["eye-outline", "Pelo y frente a la vista (sin gorra)"],
          ].map(([icono, t]) => (
            <View key={t} style={styles.tip}>
              <Ionicons name={icono} size={18} color={colors.accent} />
              <Text style={styles.tipTexto}>{t}</Text>
            </View>
          ))}
        </View>

        <Boton titulo="Tomar selfie" onPress={() => tomarFoto(true)} />
        <Boton
          titulo="Elegir de la galería"
          variante="texto"
          onPress={() => tomarFoto(false)}
        />
        <Text style={styles.privacidad}>
          Tu foto se guarda solo en este teléfono. Para analizarla se envía a la IA
          (Google Gemini) y no se guarda en nuestro servidor.
        </Text>
      </ScrollView>
    );
  }

  const a = c.analisis;
  const forma = a?.forma ? FORMAS[a.forma] : null;
  const probados = new Set(c.pruebas.map((p) => p.corte));
  const ocupado = !!c.generando || c.analizando;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Selfie + forma del rostro */}
        <View style={styles.cabecera}>
          <TouchableOpacity
            onPress={cambiarFoto}
            disabled={ocupado}
            accessibilityRole="button"
            accessibilityLabel="Cambiar foto"
          >
            <Image source={{ uri: c.foto }} style={styles.selfie} contentFit="cover" />
            <View style={styles.selfieBoton}>
              <Ionicons name="camera-outline" size={14} color={colors.onPrimary} />
            </View>
          </TouchableOpacity>
          <View style={styles.cabeceraInfo}>
            {c.analizando ? (
              <View style={styles.leyendo}>
                <ActivityIndicator color={colors.accent} />
                <Text style={styles.leyendoTexto}>Leyendo tu rostro…</Text>
              </View>
            ) : a?.esRostro ? (
              <>
                <Text style={styles.etiqueta}>TU ROSTRO</Text>
                <View style={styles.formaFila}>
                  {forma ? (
                    <Ionicons name={forma.icono} size={20} color={colors.accent} />
                  ) : null}
                  <Text style={styles.forma}>{forma ? forma.nombre : "Analizado"}</Text>
                </View>
                {a.explicacionForma ? (
                  <Text style={styles.pie}>{a.explicacionForma}</Text>
                ) : null}
                {a.cabello ? (
                  <Text style={[styles.pie, { marginTop: espacio.xs }]}>
                    <Text style={{ color: colors.text }}>Tu pelo: </Text>
                    {a.cabello}
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.forma}>No pude leer tu cara</Text>
                <Text style={styles.pie}>
                  {a?.problemaFoto || "Toca la foto para probar con otra."}
                </Text>
              </>
            )}
          </View>
        </View>

        {a?.esRostro && a.rasgos.length > 0 ? (
          <View style={styles.rasgos}>
            {a.rasgos.map((r) => (
              <View key={r} style={styles.rasgo}>
                <Text style={styles.rasgoTexto}>{r}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {c.error ? (
          <View style={styles.error}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text style={styles.errorTexto}>{c.error}</Text>
            {!a && !c.analizando ? (
              <TouchableOpacity onPress={() => c.analizar(largo)}>
                <Text style={styles.reintentar}>Reintentar</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {c.generando ? (
          <View style={styles.generando}>
            <ActivityIndicator color={colors.onAccent} />
            <View style={{ flex: 1 }}>
              <Text style={styles.generandoTitulo}>Probando «{c.generando}»</Text>
              <Text style={styles.generandoTexto}>Tarda unos 10 a 30 segundos…</Text>
            </View>
          </View>
        ) : null}

        {/* Tus pruebas */}
        {c.pruebas.length > 0 ? (
          <>
            <Text style={styles.seccion}>Tus pruebas</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.galeria}>
                {c.pruebas.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    onPress={() => setViendo(p)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver prueba: ${p.corte}`}
                  >
                    <Image source={{ uri: p.uri }} style={styles.miniatura} contentFit="cover" />
                    <Text style={styles.miniaturaTexto} numberOfLines={1}>
                      {p.corte}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </>
        ) : null}

        {a?.esRostro ? (
          <>
            {/* Recomendados */}
            <Text style={styles.seccion}>Te quedan bien</Text>
            <Chips
              opciones={LARGOS}
              valor={largo}
              color={colors.accent}
              onCambiar={(v) => {
                if (ocupado || v === largo) return;
                setLargo(v);
                c.analizar(v);
              }}
            />
            {a.recomendados.map((r) => (
              <View key={r.nombre} style={styles.corte}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.corteNombre}>{r.nombre}</Text>
                  <Text style={styles.pie}>{r.porque}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.probar, ocupado && styles.deshabilitado]}
                  disabled={ocupado}
                  onPress={() => {
                    const ya = c.pruebas.find((p) => p.corte === r.nombre);
                    if (ya) setViendo(ya);
                    else probar(r.nombre, r.detalle);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${probados.has(r.nombre) ? "Ver" : "Probar"} ${r.nombre}`}
                >
                  <Ionicons
                    name={probados.has(r.nombre) ? "eye-outline" : "sparkles-outline"}
                    size={15}
                    color={colors.onAccent}
                  />
                  <Text style={styles.probarTexto}>
                    {probados.has(r.nombre) ? "Ver" : "Probar"}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}

            {a.evitar.length > 0 ? (
              <>
                <Text style={styles.seccion}>Mejor evita</Text>
                <View style={styles.tarjeta}>
                  {a.evitar.map((e) => (
                    <View key={e.nombre} style={styles.tip}>
                      <Ionicons name="close-circle-outline" size={18} color={colors.warning} />
                      <Text style={styles.tipTexto}>
                        <Text style={{ fontWeight: "700" }}>{e.nombre}: </Text>
                        {e.porque}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            {a.consejo ? (
              <View style={[styles.tarjeta, styles.consejo]}>
                <Ionicons name="bulb-outline" size={18} color={colors.accent} />
                <Text style={[styles.tipTexto, { flex: 1 }]}>{a.consejo}</Text>
              </View>
            ) : null}
          </>
        ) : null}

        {/* Pedido libre: también funciona si el análisis falló */}
        <Text style={styles.seccion}>Pide el corte que quieras</Text>
        <Campo
          placeholder="Ej: degradado alto con rizos arriba"
          value={pedido}
          onChangeText={setPedido}
          maxLength={120}
          returnKeyType="go"
          onSubmitEditing={() => !ocupado && pedido.trim() && probar(pedido)}
        />
        <View style={styles.ideas}>
          {IDEAS.map((i) => (
            <TouchableOpacity key={i} style={styles.idea} onPress={() => setPedido(i)}>
              <Text style={styles.ideaTexto}>{i}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Boton
          titulo={c.generando ? "Generando…" : "Probar este corte"}
          onPress={() => !ocupado && pedido.trim() && probar(pedido)}
          style={(!pedido.trim() || ocupado) && styles.deshabilitado}
        />
        {c.restantes != null ? (
          <Text style={styles.privacidad}>Te quedan {c.restantes} pruebas hoy.</Text>
        ) : null}

        <Boton titulo="Borrar mi foto y pruebas" variante="texto" onPress={borrarTodo} />
        {!persiste ? (
          <Text style={styles.privacidad}>
            En la web las pruebas no se guardan al cerrar la pestaña.
          </Text>
        ) : null}
      </ScrollView>

      <VisorPrueba
        prueba={viendo}
        original={c.foto}
        onCerrar={() => setViendo(null)}
        onBorrar={(id) => {
          setViendo(null);
          c.borrarPrueba(id);
        }}
      />
    </View>
  );
}

/** Foto grande con antes/después: mantén presionado para ver tu foto original. */
function VisorPrueba({ prueba, original, onCerrar, onBorrar }) {
  const [antes, setAntes] = useState(false);
  if (!prueba) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onCerrar}>
      <View style={styles.visor}>
        <View style={styles.visorTop}>
          <TouchableOpacity onPress={onCerrar} style={styles.visorBoton} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.visorTitulo} numberOfLines={1}>
            {antes ? "Antes" : prueba.corte}
          </Text>
          <View style={styles.visorBoton} />
        </View>

        <Pressable
          style={{ flex: 1 }}
          onPressIn={() => setAntes(true)}
          onPressOut={() => setAntes(false)}
          accessibilityLabel="Mantén presionado para ver tu foto original"
        >
          <Image
            source={{ uri: antes ? original : prueba.uri }}
            style={{ flex: 1 }}
            contentFit="contain"
            transition={120}
          />
        </Pressable>

        <Text style={styles.visorAyuda}>Mantén presionada la foto para ver el antes</Text>
        <View style={styles.visorAcciones}>
          {Platform.OS !== "web" ? (
            <TouchableOpacity style={styles.visorAccion} onPress={() => compartir(prueba.uri)}>
              <Ionicons name="share-social-outline" size={20} color={colors.text} />
              <Text style={styles.visorAccionTexto}>Compartir</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.visorAccion} onPress={() => onBorrar(prueba.id)}>
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
            <Text style={[styles.visorAccionTexto, { color: colors.danger }]}>Borrar</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.aviso}>
          Imagen generada con IA: es una aproximación, tu peluquero tiene la última palabra.
        </Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centro: { justifyContent: "center", alignItems: "center" },
  content: { padding: espacio.lg, paddingBottom: 48 },

  hero: { alignItems: "center", marginTop: espacio.lg, marginBottom: espacio.xl },
  heroIcono: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: espacio.lg,
  },
  heroTitulo: { ...tipo.grande, color: colors.text, textAlign: "center" },
  heroTexto: {
    ...tipo.cuerpo,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: espacio.sm,
    lineHeight: 20,
  },

  tarjeta: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.lg,
    gap: espacio.md,
  },
  seccionMini: { ...tipo.etiqueta, color: colors.textSecondary },
  tip: { flexDirection: "row", alignItems: "flex-start", gap: espacio.md },
  tipTexto: { ...tipo.cuerpo, color: colors.text, flexShrink: 1, lineHeight: 20 },
  privacidad: {
    ...tipo.pie,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: espacio.sm,
    marginBottom: espacio.sm,
  },

  cabecera: { flexDirection: "row", gap: espacio.lg, marginBottom: espacio.md },
  selfie: { width: 104, height: 138, borderRadius: radio.tarjeta, backgroundColor: colors.card },
  selfieBoton: {
    position: "absolute",
    right: 6,
    bottom: 6,
    backgroundColor: colors.primary,
    borderRadius: radio.pastilla,
    padding: 6,
  },
  cabeceraInfo: { flex: 1, justifyContent: "center" },
  leyendo: { flexDirection: "row", alignItems: "center", gap: espacio.sm },
  leyendoTexto: { ...tipo.cuerpo, color: colors.textSecondary },
  etiqueta: { ...tipo.etiqueta, color: colors.textSecondary, marginBottom: 2 },
  formaFila: { flexDirection: "row", alignItems: "center", gap: espacio.sm },
  forma: { ...tipo.titulo, color: colors.text, marginBottom: espacio.xs },
  pie: { ...tipo.pie, color: colors.textSecondary, lineHeight: 17 },

  rasgos: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.md },
  rasgo: {
    backgroundColor: colors.input,
    borderRadius: radio.pastilla,
    paddingHorizontal: espacio.md,
    paddingVertical: 6,
  },
  rasgoTexto: { ...tipo.pie, color: colors.text },

  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    backgroundColor: colors.danger + "1A",
    borderRadius: radio.control,
    padding: espacio.md,
    marginBottom: espacio.md,
  },
  errorTexto: { ...tipo.pie, color: colors.text, flex: 1 },
  reintentar: { ...tipo.subtitulo, color: colors.accent },

  generando: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: colors.accent,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.md,
  },
  generandoTitulo: { ...tipo.subtitulo, color: colors.onAccent },
  generandoTexto: { ...tipo.pie, color: colors.onAccent },

  seccion: {
    ...tipo.titulo,
    color: colors.text,
    marginTop: espacio.xl,
    marginBottom: espacio.md,
  },
  galeria: { flexDirection: "row", gap: espacio.md },
  miniatura: { width: 110, height: 146, borderRadius: radio.tarjeta, backgroundColor: colors.card },
  miniaturaTexto: { ...tipo.pie, color: colors.textSecondary, width: 110, marginTop: espacio.xs },

  corte: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginTop: espacio.sm,
  },
  corteNombre: { ...tipo.subtitulo, color: colors.text, marginBottom: 2 },
  probar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: radio.pastilla,
    paddingHorizontal: espacio.md,
    minHeight: 40,
  },
  probarTexto: { ...tipo.subtitulo, color: colors.onAccent, fontSize: 13 },
  deshabilitado: { opacity: 0.4 },
  consejo: { flexDirection: "row", alignItems: "flex-start", marginTop: espacio.sm },

  ideas: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.lg },
  idea: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radio.pastilla,
    paddingHorizontal: espacio.md,
    paddingVertical: 6,
  },
  ideaTexto: { ...tipo.pie, color: colors.textSecondary },

  visor: { flex: 1, backgroundColor: "#000", paddingTop: 40, paddingBottom: espacio.xl },
  visorTop: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: espacio.sm,
    marginBottom: espacio.sm,
  },
  visorBoton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  visorTitulo: { ...tipo.titulo, color: colors.text, flex: 1, textAlign: "center" },
  visorAyuda: { ...tipo.pie, color: colors.textMuted, textAlign: "center", marginTop: espacio.md },
  visorAcciones: {
    flexDirection: "row",
    justifyContent: "center",
    gap: espacio.xxl,
    marginTop: espacio.md,
  },
  visorAccion: { alignItems: "center", gap: 4, minWidth: 64, minHeight: 48 },
  visorAccionTexto: { ...tipo.pie, color: colors.text },
  aviso: {
    ...tipo.pie,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: espacio.xl,
    marginTop: espacio.sm,
  },
});
