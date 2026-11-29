import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ACENTO, COLOR_MANIQUI, nombrePrenda } from "../../armario/catalogo";
import { describirEjes } from "../../armario/colorimetria";
import { capacidades } from "../../armario/imagenes";
import { colors } from "../../constants/colors";
import { GrillaPaleta } from "./Hojas";
import { Maniqui } from "./Maniqui";
import { BotonAccion, Chip, MiniPrenda, Titulo } from "./ui";

const DIA = 24 * 60 * 60 * 1000;

export function TabEstilo({ armario, paleta, acciones }) {
  const { ajustes, prendas, historial, valoraciones } = armario;
  const cap = capacidades();

  const stats = useMemo(() => {
    const masUsadas = [...prendas].filter((p) => p.vecesUsada).sort((a, b) => b.vecesUsada - a.vecesUsada).slice(0, 3);
    const olvidadas = prendas
      .filter((p) => (p.estado || "ACTIVA") === "ACTIVA")
      .map((p) => ({ p, dias: Math.floor((Date.now() - new Date(p.ultimaVezUsada || p.fechaAlta).getTime()) / DIA) }))
      .filter((x) => x.dias > 30)
      .sort((a, b) => b.dias - a.dias)
      .slice(0, 3);
    const media = valoraciones.length ? valoraciones.reduce((s, v) => s + v.estrellas, 0) / valoraciones.length : null;
    return { masUsadas, olvidadas, media, usos: historial.length };
  }, [prendas, historial, valoraciones]);

  function borrarTodo() {
    const hacer = () => armario.reiniciar();
    if (Platform.OS === "web") {
      if (window.confirm("¿Borrar todo el armario, historial y ajustes? No se puede deshacer.")) hacer();
      return;
    }
    Alert.alert("Borrar todo", "Se eliminan prendas, fotos, historial, favoritos y ajustes. No se puede deshacer.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Borrar", style: "destructive", onPress: hacer },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
      {/* Maniquí */}
      <Titulo>Tu maniquí</Titulo>
      <View style={styles.card}>
        <View style={styles.maniquiFila}>
          <Maniqui silueta={ajustes.silueta} colorCuerpo={ajustes.colorManiqui} alto={200} />
          <View style={{ flex: 1, gap: 10 }}>
            <Text style={styles.label}>Silueta</Text>
            <View style={styles.wrap}>
              <Chip compacto icono="woman-outline" texto="Femenina" activo={ajustes.silueta === "FEMENINA"} onPress={() => armario.ajustar({ silueta: "FEMENINA" })} />
              <Chip compacto icono="man-outline" texto="Masculina" activo={ajustes.silueta === "MASCULINA"} onPress={() => armario.ajustar({ silueta: "MASCULINA" })} />
            </View>
            <Text style={styles.label}>Color</Text>
            <View style={styles.wrap}>
              {Object.entries(COLOR_MANIQUI).map(([id, hex]) => (
                <Pressable
                  key={id}
                  onPress={() => armario.ajustar({ colorManiqui: id })}
                  style={[styles.colorManiqui, ajustes.colorManiqui === id && { borderColor: ACENTO }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Maniquí ${id.toLowerCase()}`}
                  accessibilityState={{ selected: ajustes.colorManiqui === id }}
                >
                  <View style={[styles.colorManiquiPunto, { backgroundColor: hex }]} />
                  <Text style={styles.colorManiquiTexto}>{id === "GRIS" ? "Gris" : "Beige"}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.ayuda}>Las prendas no tienen género: cualquiera va en cualquier maniquí.</Text>
          </View>
        </View>
      </View>

      {/* Paleta */}
      <Titulo accion={paleta ? "Rehacer test" : null} onAccion={acciones.hacerTest}>
        Tu paleta de color
      </Titulo>
      <View style={styles.card}>
        {paleta ? (
          <>
            <Text style={styles.paletaNombre}>{paleta.nombre}</Text>
            {ajustes.ejesColorimetria ? <Text style={styles.ayuda}>{describirEjes(ajustes.ejesColorimetria)}</Text> : null}
            <View style={{ marginTop: 12 }}>
              <GrillaPaleta paleta={paleta} tam={30} />
            </View>
            <Text style={styles.nota}>Borrador de paleta sin validar por una asesora de imagen. Úsala como guía.</Text>
          </>
        ) : (
          <>
            <Text style={styles.ayuda}>
              8 preguntas rápidas sobre tu piel, cabello y ojos para saber qué colores te favorecen cerca de la cara.
            </Text>
            <BotonAccion titulo="Hacer el test de colorimetría" icono="color-palette" style={{ marginTop: 14 }} onPress={acciones.hacerTest} />
          </>
        )}
      </View>

      {/* Ciudad y reglas */}
      <Titulo>Clima y rotación</Titulo>
      <View style={styles.card}>
        <Pressable style={styles.fila} onPress={acciones.elegirCiudad} accessibilityRole="button" accessibilityLabel="Cambiar ciudad">
          <Ionicons name="location-outline" size={20} color={ACENTO} />
          <View style={{ flex: 1 }}>
            <Text style={styles.filaTitulo}>{ajustes.ciudad ? ajustes.ciudad.nombre : "Sin ciudad"}</Text>
            <Text style={styles.ayuda}>{ajustes.ciudad ? ajustes.ciudad.region : "Toca para elegirla"}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Pressable>
        {ajustes.ajusteAbrigo ? (
          <Text style={[styles.ayuda, { marginTop: 10 }]}>
            Aprendí de tus valoraciones: te recomiendo {ajustes.ajusteAbrigo > 0 ? "más" : "menos"} abrigo que el promedio ({ajustes.ajusteAbrigo > 0 ? "+" : ""}
            {ajustes.ajusteAbrigo}).
          </Text>
        ) : null}
        <Text style={styles.label}>No repetir el mismo outfit en</Text>
        <View style={styles.wrap}>
          {[3, 5, 7, 10, 14].map((n) => (
            <Chip key={n} compacto texto={`${n} días`} activo={ajustes.diasSinRepetirOutfit === n} onPress={() => armario.ajustar({ diasSinRepetirOutfit: n })} />
          ))}
        </View>
        <Text style={styles.label}>Dejar descansar cada prenda</Text>
        <View style={styles.wrap}>
          {[1, 2, 3].map((n) => (
            <Chip key={n} compacto texto={`${n} día${n > 1 ? "s" : ""}`} activo={ajustes.diasSinRepetirPrenda === n} onPress={() => armario.ajustar({ diasSinRepetirPrenda: n })} />
          ))}
        </View>
        <Text style={styles.ayuda}>Calzado, jeans y accesorios neutros se pueden repetir: la gente lo hace a propósito.</Text>
        <Text style={styles.label}>Cuando estoy bajoneado quiero…</Text>
        <View style={styles.wrap}>
          <Chip compacto icono="cafe-outline" texto="Algo cómodo" activo={(ajustes.modoBajoneado || "ACOMPANAR") === "ACOMPANAR"} onPress={() => armario.ajustar({ modoBajoneado: "ACOMPANAR" })} />
          <Chip compacto icono="sunny-outline" texto="Que me suba el ánimo" activo={ajustes.modoBajoneado === "LEVANTAR"} onPress={() => armario.ajustar({ modoBajoneado: "LEVANTAR" })} />
        </View>
      </View>

      {/* Estadísticas */}
      <Titulo>Tu armario en números</Titulo>
      <View style={styles.card}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Numero num={prendas.length} texto="prendas" />
          <Numero num={stats.usos} texto="días registrados" />
          <Numero num={stats.media ? stats.media.toFixed(1) : "–"} texto="valoración media" />
        </View>
        {stats.masUsadas.length ? (
          <>
            <Text style={styles.label}>Tus favoritas de uso</Text>
            {stats.masUsadas.map((p) => (
              <View key={p.id} style={styles.filaPrenda}>
                <MiniPrenda prenda={p} tam={36} radio={10} />
                <Text style={styles.filaTitulo}>{nombrePrenda(p)}</Text>
                <Text style={styles.ayuda}>{p.vecesUsada}×</Text>
              </View>
            ))}
          </>
        ) : null}
        {stats.olvidadas.length ? (
          <>
            <Text style={styles.label}>Te están esperando</Text>
            {stats.olvidadas.map(({ p, dias }) => (
              <View key={p.id} style={styles.filaPrenda}>
                <MiniPrenda prenda={p} tam={36} radio={10} />
                <Text style={styles.filaTitulo}>{nombrePrenda(p)}</Text>
                <Text style={styles.ayuda}>{dias} días</Text>
              </View>
            ))}
          </>
        ) : null}
        {!stats.masUsadas.length && !stats.olvidadas.length ? (
          <Text style={[styles.ayuda, { marginTop: 12 }]}>Marca “Lo usaré hoy” unos días y aquí verás tus patrones.</Text>
        ) : null}
      </View>

      {/* Privacidad */}
      <Titulo>Privacidad</Titulo>
      <View style={styles.card}>
        <View style={styles.fila}>
          <Ionicons name="lock-closed-outline" size={20} color={colors.success} />
          <Text style={[styles.ayuda, { flex: 1, marginTop: 0 }]}>
            Tus fotos y tu armario viven solo en este teléfono. Al clima solo se envían las coordenadas aproximadas de tu ciudad.
          </Text>
        </View>
        {!cap.colorAutomatico ? (
          <View style={[styles.fila, { marginTop: 10 }]}>
            <Ionicons name="information-circle-outline" size={20} color={colors.warning} />
            <Text style={[styles.ayuda, { flex: 1, marginTop: 0 }]}>
              Para detectar colores automáticamente y guardar las fotos de forma permanente, recompila la app (nuevos módulos nativos).
            </Text>
          </View>
        ) : null}
        <BotonAccion titulo="Borrar todo el armario" icono="trash-outline" variante="oscuro" style={{ marginTop: 14 }} onPress={borrarTodo} />
      </View>
      <Text style={styles.creditos}>Inspirado en el proyecto “Carrusel de atuendos” · Clima: Open-Meteo.com (CC BY 4.0)</Text>
    </ScrollView>
  );
}

function Numero({ num, texto }) {
  return (
    <View style={styles.numero}>
      <Text style={styles.numeroNum}>{num}</Text>
      <Text style={styles.numeroTexto}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#262626",
  },
  maniquiFila: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: "700", marginTop: 14, marginBottom: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  ayuda: { color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  nota: { color: colors.textMuted, fontSize: 11, marginTop: 8, fontStyle: "italic" },
  colorManiqui: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: "#2c2c2c",
  },
  colorManiquiPunto: { width: 18, height: 18, borderRadius: 9 },
  colorManiquiTexto: { color: colors.text, fontSize: 13 },
  paletaNombre: { color: colors.text, fontSize: 22, fontWeight: "800" },
  fila: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  filaTitulo: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "600" },
  filaPrenda: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  numero: { flex: 1, backgroundColor: colors.input, borderRadius: 14, padding: 12 },
  numeroNum: { color: colors.text, fontSize: 22, fontWeight: "800" },
  numeroTexto: { color: colors.textMuted, fontSize: 11 },
  creditos: { color: "#555", fontSize: 10, textAlign: "center", marginTop: 24, paddingHorizontal: 24 },
});
