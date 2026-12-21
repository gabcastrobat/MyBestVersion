import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Linking,
  Modal,
  Platform,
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
import { armarPrompt } from "../src/cortes/prompt";
import { useCortes } from "../src/hooks/useCortes";

// Probador de cortes: selfie → la IA lee tu rostro y te recomienda cortes →
// tocas uno (o escribes el que quieras) y te armamos el prompt para pegarlo en
// la app de Gemini con tu selfie. Generar la foto desde aquí cuesta dinero
// (los modelos de imágenes de Gemini no tienen capa gratis), así que lo hace
// la persona en su propia cuenta.

const URL_GEMINI = "https://gemini.google.com/app";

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

async function compartirSelfie(uri) {
  const sharing = cargarSharing();
  if (!sharing || !(await sharing.isAvailableAsync().catch(() => false))) {
    Alert.alert("No disponible", "Este teléfono no puede compartir la imagen.");
    return;
  }
  await sharing.shareAsync(uri, { mimeType: "image/jpeg", dialogTitle: "Enviar mi selfie a Gemini" });
}

export default function CortesScreen() {
  const c = useCortes();
  const [pedido, setPedido] = useState("");
  const [largo, setLargo] = useState("");
  const [prompt, setPrompt] = useState(null); // { corte, texto } abierto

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
    Alert.alert("Nueva foto", "¿De dónde la sacamos?", [
      { text: "Cámara", onPress: () => tomarFoto(true) },
      { text: "Galería", onPress: () => tomarFoto(false) },
      { text: "Cancelar", style: "cancel" },
    ]);
  }

  function abrirPrompt(corte, detalle, porque) {
    const nombre = corte.trim();
    if (!nombre) return;
    const a = c.analisis?.esRostro ? c.analisis : null;
    setPrompt({
      corte: nombre,
      texto: armarPrompt({
        corte: nombre,
        detalle,
        porque,
        forma: a?.forma ? FORMAS[a.forma]?.nombre : undefined,
        rasgos: a?.rasgos,
        cabello: a?.cabello,
      }),
    });
  }

  function borrarTodo() {
    Alert.alert(
      "¿Borrar todo?",
      "Se borran tu selfie y el análisis de este teléfono.",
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
            favorecen y te arma el prompt para verte con el que elijas en Gemini.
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
  const ocupado = c.analizando;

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
                  onPress={() => abrirPrompt(r.nombre, r.detalle, r.porque)}
                  accessibilityRole="button"
                  accessibilityLabel={`Prompt para probar ${r.nombre} en Gemini`}
                >
                  <Ionicons name="sparkles-outline" size={15} color={colors.onAccent} />
                  <Text style={styles.probarTexto}>Prompt</Text>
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
          onSubmitEditing={() => abrirPrompt(pedido)}
        />
        <View style={styles.ideas}>
          {IDEAS.map((i) => (
            <TouchableOpacity key={i} style={styles.idea} onPress={() => setPedido(i)}>
              <Text style={styles.ideaTexto}>{i}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Boton
          titulo="Crear prompt"
          onPress={() => abrirPrompt(pedido)}
          style={!pedido.trim() && styles.deshabilitado}
        />

        <Boton titulo="Borrar mi foto" variante="texto" onPress={borrarTodo} />
      </ScrollView>

      <VisorPrompt prompt={prompt} selfie={c.foto} onCerrar={() => setPrompt(null)} />
    </View>
  );
}

/** Prompt listo para Gemini: copiarlo, mandar la selfie y abrir la app. */
function VisorPrompt({ prompt, selfie, onCerrar }) {
  const [copiado, setCopiado] = useState(false);
  if (!prompt) return null;
  const movil = Platform.OS !== "web";

  function copiar() {
    Clipboard.setString(prompt.texto);
    setCopiado(true);
  }

  function cerrar() {
    setCopiado(false);
    onCerrar();
  }

  return (
    <Modal visible animationType="slide" onRequestClose={cerrar}>
      <View style={styles.visor}>
        <View style={styles.visorTop}>
          <TouchableOpacity onPress={cerrar} style={styles.visorBoton} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.visorTitulo} numberOfLines={1}>
            {prompt.corte}
          </Text>
          <View style={styles.visorBoton} />
        </View>

        <ScrollView contentContainerStyle={styles.visorContenido}>
          <Text style={styles.seccionMini}>CÓMO VERTE CON ESTE CORTE (GRATIS)</Text>
          {[
            "Copia el prompt.",
            movil
              ? "Envía tu selfie a Gemini y elige la app de Gemini."
              : "Abre Gemini y adjunta tu selfie.",
            "Pega el prompt en el chat y envíalo.",
          ].map((t, i) => (
            <View key={t} style={styles.paso}>
              <Text style={styles.pasoNumero}>{i + 1}</Text>
              <Text style={styles.tipTexto}>{t}</Text>
            </View>
          ))}

          <View style={styles.promptCaja}>
            <Text style={styles.promptTexto} selectable>
              {prompt.texto}
            </Text>
          </View>

          <Boton
            titulo={copiado ? "¡Copiado!" : "1. Copiar prompt"}
            onPress={copiar}
          />
          {movil && selfie ? (
            <Boton
              titulo="2. Enviar mi selfie a Gemini"
              variante="texto"
              onPress={() => compartirSelfie(selfie).catch(() => {})}
            />
          ) : (
            <Boton
              titulo="2. Abrir Gemini"
              variante="texto"
              onPress={() => Linking.openURL(URL_GEMINI).catch(() => {})}
            />
          )}
          <Text style={styles.aviso}>
            La foto la genera Gemini en tu cuenta: es una aproximación, tu peluquero
            tiene la última palabra.
          </Text>
        </ScrollView>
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

  seccion: {
    ...tipo.titulo,
    color: colors.text,
    marginTop: espacio.xl,
    marginBottom: espacio.md,
  },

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

  visor: { flex: 1, backgroundColor: colors.background, paddingTop: 40 },
  visorContenido: { padding: espacio.lg, paddingBottom: 48, gap: espacio.md },
  paso: { flexDirection: "row", alignItems: "center", gap: espacio.md },
  pasoNumero: {
    ...tipo.subtitulo,
    color: colors.onAccent,
    backgroundColor: colors.accent,
    width: 24,
    height: 24,
    borderRadius: 12,
    textAlign: "center",
    lineHeight: 24,
    overflow: "hidden",
  },
  promptCaja: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    borderWidth: 1,
    borderColor: colors.border,
    padding: espacio.lg,
  },
  promptTexto: { ...tipo.pie, color: colors.text, lineHeight: 18 },
  visorTop: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: espacio.sm,
    marginBottom: espacio.sm,
  },
  visorBoton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  visorTitulo: { ...tipo.titulo, color: colors.text, flex: 1, textAlign: "center" },
  aviso: {
    ...tipo.pie,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: espacio.xl,
    marginTop: espacio.sm,
  },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
