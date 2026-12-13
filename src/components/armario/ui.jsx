import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ACENTO, TIPOS } from "../../armario/catalogo";
import { ajustarLuz, textoSobre } from "../../armario/color";
import { colors } from "../../constants/colors";

export function vibrar(tipo = "ligero") {
  if (Platform.OS === "web") return;
  if (tipo === "exito") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.selectionAsync().catch(() => {});
}

export function Chip({ texto, activo, onPress, icono, emoji, color, compacto }) {
  return (
    <Pressable
      onPress={() => {
        vibrar();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.chip,
        compacto && styles.chipCompacto,
        activo && { backgroundColor: color || ACENTO, borderColor: color || ACENTO },
        pressed && { opacity: 0.75 },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: !!activo }}
      accessibilityLabel={texto}
    >
      {emoji ? <Text style={styles.chipEmoji}>{emoji}</Text> : null}
      {icono ? <Ionicons name={icono} size={15} color={activo ? "#111" : colors.textSecondary} /> : null}
      <Text style={[styles.chipTexto, activo && { color: "#111", fontWeight: "700" }]}>{texto}</Text>
    </Pressable>
  );
}

export function FilaChips({ children, style }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.filaChips, style]}>
      {children}
    </ScrollView>
  );
}

export function Segmento({ opciones, valor, onChange }) {
  // Con muchas opciones el texto no cabe al lado del icono: va debajo
  const apilado = opciones.length > 4;
  return (
    <View style={styles.segmento} accessibilityRole="tablist">
      {opciones.map((o) => {
        const activo = o.id === valor;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              vibrar();
              onChange(o.id);
            }}
            style={[styles.segBtn, apilado && styles.segBtnApilado, activo && styles.segBtnActivo]}
            accessibilityRole="tab"
            accessibilityState={{ selected: activo }}
            accessibilityLabel={o.nombre}
          >
            <Ionicons name={o.icono} size={17} color={activo ? "#111" : colors.textSecondary} />
            <Text style={[styles.segTexto, apilado && styles.segTextoApilado, activo && styles.segTextoActivo]} numberOfLines={1}>
              {o.nombre}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Titulo({ children, accion, onAccion }) {
  return (
    <View style={styles.tituloFila}>
      <Text style={styles.titulo}>{children}</Text>
      {accion ? (
        <Pressable onPress={onAccion} hitSlop={10} accessibilityRole="button">
          <Text style={styles.tituloAccion}>{accion}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Muestra({ hex, tam = 28, activo, onPress, etiqueta }) {
  const contenido = (
    <View
      style={[
        { width: tam, height: tam, borderRadius: tam / 2, backgroundColor: hex },
        styles.muestra,
        activo && { borderColor: ACENTO, borderWidth: 3 },
      ]}
    >
      {activo ? <Ionicons name="checkmark" size={tam * 0.5} color={textoSobre(hex)} /> : null}
    </View>
  );
  if (!onPress) return contenido;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta || `Color ${hex}`} hitSlop={4}>
      {contenido}
    </Pressable>
  );
}

/** Miniatura de prenda: la foto si existe; si no, su color con el icono del tipo. */
export function MiniPrenda({ prenda, tam = 64, radio = 16 }) {
  const color = prenda?.colorPrincipal || "#555";
  if (prenda?.foto) {
    return (
      <View style={{ width: tam, height: tam, borderRadius: radio, overflow: "hidden", backgroundColor: colors.input }}>
        <Image source={{ uri: prenda.foto }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
        <View style={[styles.puntoColor, { backgroundColor: color, width: tam * 0.22, height: tam * 0.22, borderRadius: tam * 0.11 }]} />
      </View>
    );
  }
  const icono = TIPOS[prenda?.tipo]?.icono || "hanger";
  return (
    <View
      style={{
        width: tam,
        height: tam,
        borderRadius: radio,
        backgroundColor: color,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <View style={[styles.brilloMini, { backgroundColor: ajustarLuz(color, 10) }]} />
      <MaterialCommunityIcons name={icono} size={tam * 0.5} color={textoSobre(color)} style={{ opacity: 0.85 }} />
    </View>
  );
}

export function Estrellas({ valor, onChange, tam = 34 }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, justifyContent: "center" }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          onPress={() => {
            vibrar();
            onChange(n);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${n} estrellas`}
          hitSlop={4}
        >
          <Ionicons name={n <= valor ? "star" : "star-outline"} size={tam} color={n <= valor ? "#FFD166" : colors.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

/** Selector 1-5 con puntos (abrigo, formalidad). */
export function Escala({ valor, onChange, icono, etiquetas }) {
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const activo = n <= valor;
          return (
            <Pressable
              key={n}
              onPress={() => {
                vibrar();
                onChange(n);
              }}
              style={[styles.escalaBtn, activo && { backgroundColor: ACENTO }]}
              accessibilityRole="button"
              accessibilityLabel={`${n} de 5`}
              accessibilityState={{ selected: n === valor }}
            >
              <Ionicons name={icono} size={16} color={activo ? "#111" : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
      {etiquetas ? (
        <View style={styles.escalaEtiquetas}>
          <Text style={styles.escalaEtiqueta}>{etiquetas[0]}</Text>
          <Text style={styles.escalaEtiqueta}>{etiquetas[1]}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function BotonAccion({ titulo, icono, onPress, variante = "acento", style, deshabilitado }) {
  const v = {
    acento: { bg: ACENTO, fg: "#111" },
    claro: { bg: colors.primary, fg: colors.onPrimary },
    oscuro: { bg: colors.input, fg: colors.text },
  }[variante];
  return (
    <Pressable
      onPress={deshabilitado ? undefined : onPress}
      style={({ pressed }) => [
        styles.botonAccion,
        { backgroundColor: v.bg, opacity: deshabilitado ? 0.4 : pressed ? 0.8 : 1 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!deshabilitado }}
      accessibilityLabel={titulo}
    >
      {icono ? <Ionicons name={icono} size={18} color={v.fg} /> : null}
      <Text style={[styles.botonAccionTexto, { color: v.fg }]}>{titulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: 19,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#2c2c2c",
  },
  chipCompacto: { minHeight: 34, paddingHorizontal: 12 },
  chipEmoji: { fontSize: 15 },
  chipTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: "500" },
  filaChips: { gap: 8, paddingHorizontal: 16, paddingVertical: 2 },
  segmento: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 4,
    marginHorizontal: 16,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 42,
    borderRadius: 12,
  },
  segBtnApilado: { flexDirection: "column", gap: 2, minHeight: 50, paddingHorizontal: 2 },
  segBtnActivo: { backgroundColor: ACENTO },
  segTexto: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  segTextoApilado: { fontSize: 11 },
  segTextoActivo: { color: "#111" },
  tituloFila: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 22,
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  titulo: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: 0.2 },
  tituloAccion: { color: ACENTO, fontSize: 13, fontWeight: "600" },
  muestra: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  puntoColor: {
    position: "absolute",
    right: 5,
    bottom: 5,
    borderWidth: 2,
    borderColor: "#fff",
  },
  brilloMini: {
    position: "absolute",
    top: -20,
    left: -20,
    width: "70%",
    height: "70%",
    borderRadius: 999,
    opacity: 0.6,
  },
  escalaBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  escalaEtiquetas: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  escalaEtiqueta: { color: colors.textMuted, fontSize: 11 },
  botonAccion: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 18,
  },
  botonAccionTexto: { fontSize: 15, fontWeight: "700" },
});
