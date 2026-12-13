import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { ACENTO, ACENTO_2, nombrePrenda } from "../../armario/catalogo";
import { describirCodigo, fraseDelDia } from "../../armario/clima";
import { colors } from "../../constants/colors";
import { Maniqui } from "./Maniqui";
import { MiniPrenda, vibrar } from "./ui";

/** Aparece con un fundido suave cada vez que cambia `clave`. */
export function Aparecer({ clave, style, children }) {
  const [op] = useState(() => new Animated.Value(0));
  useEffect(() => {
    op.setValue(0);
    Animated.timing(op, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [clave, op]);
  return (
    <Animated.View
      style={[style, { opacity: op, transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** Fondo en degradado vertical (#2A2A2A → #050505, como el plan) con bandas. */
export function FondoDegradado({ desde = [42, 42, 42], hasta = [8, 8, 8], bandas = 10, radio = 0 }) {
  const items = [];
  for (let i = 0; i < bandas; i++) {
    const t = i / (bandas - 1);
    const c = desde.map((d, k) => Math.round(d + (hasta[k] - d) * t));
    items.push(<View key={i} style={{ flex: 1, backgroundColor: `rgb(${c.join(",")})` }} />);
  }
  return <View style={[StyleSheet.absoluteFill, { borderRadius: radio, overflow: "hidden" }]}>{items}</View>;
}

function Anillo({ valor }) {
  const pct = Math.round(valor * 100);
  return (
    <View style={styles.anillo} accessibilityLabel={`Coincidencia ${pct} por ciento`}>
      <Text style={styles.anilloNum}>{pct}</Text>
      <Text style={styles.anilloPct}>% match</Text>
    </View>
  );
}

/**
 * Tarjeta de outfit: maniquí vestido + piezas + razones.
 * @param {"grande"|"carrusel"} variante
 * @param {Set<string>} [fijas] prendas que el usuario fijó (se marcan con un pin)
 */
export function TarjetaOutfit({ outfit, ajustes, esFavorito, onFavorito, alto = 330, variante = "grande", etiqueta, interactivo = true, fijas }) {
  if (!outfit) return null;
  const grande = variante === "grande";
  return (
    <View style={styles.tarjeta}>
      <FondoDegradado radio={24} />
      <View style={styles.cabecera}>
        {etiqueta ? (
          <View style={styles.etiqueta}>
            <Ionicons name="sparkles" size={12} color="#111" />
            <Text style={styles.etiquetaTexto}>{etiqueta}</Text>
          </View>
        ) : (
          <View />
        )}
        {onFavorito ? (
          <Pressable
            onPress={() => {
              vibrar();
              onFavorito(outfit);
            }}
            hitSlop={12}
            style={styles.corazon}
            accessibilityRole="button"
            accessibilityLabel={esFavorito ? "Quitar de favoritos" : "Guardar en favoritos"}
          >
            <Ionicons name={esFavorito ? "heart" : "heart-outline"} size={22} color={esFavorito ? ACENTO_2 : colors.text} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.cuerpo}>
        <Aparecer clave={outfit.id} style={styles.maniquiBox}>
          <Maniqui outfit={outfit} silueta={ajustes.silueta} colorCuerpo={ajustes.colorManiqui} alto={alto} interactivo={interactivo} />
        </Aparecer>
        <View style={styles.columna}>
          <Anillo valor={outfit.puntaje} />
          <View style={styles.armonia}>
            <Ionicons name="color-palette-outline" size={12} color={ACENTO} />
            <Text style={styles.armoniaTexto}>{outfit.armonia}</Text>
          </View>
          <View style={styles.piezas}>
            {outfit.lista.map((p) => (
              <View key={p.id} style={styles.pieza} accessible accessibilityLabel={`${nombrePrenda(p)}${fijas?.has(p.id) ? ", elegida por ti" : ""}`}>
                <MiniPrenda prenda={p} tam={grande ? 40 : 34} radio={11} />
                <Text style={styles.piezaTexto} numberOfLines={2}>
                  {nombrePrenda(p)}
                </Text>
                {fijas?.has(p.id) ? <Ionicons name="pin" size={15} color={ACENTO} /> : null}
              </View>
            ))}
          </View>
        </View>
      </View>

      {outfit.razones?.length ? (
        <View style={styles.razones}>
          {outfit.razones.map((r) => (
            <View key={r.texto} style={styles.razon}>
              <Ionicons name={r.icono} size={14} color={ACENTO} />
              <Text style={styles.razonTexto}>{r.texto}</Text>
            </View>
          ))}
          {outfit.avisos?.map((a) => (
            <View key={a.texto} style={styles.razon}>
              <Ionicons name={a.icono} size={14} color={colors.warning} />
              <Text style={[styles.razonTexto, { color: colors.warning }]}>{a.texto}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {interactivo ? <Text style={styles.pista}>↔ Arrastra el maniquí para girarlo</Text> : null}
    </View>
  );
}

export function TarjetaClima({ clima, analisis, ciudad, cargando, onCiudad, onRefrescar }) {
  if (!clima || !analisis) {
    return (
      <View style={[styles.clima, { alignItems: "center", justifyContent: "center", minHeight: 96 }]}>
        <ActivityIndicator color={ACENTO} />
      </View>
    );
  }
  const desc = describirCodigo(clima.codigo, clima.esDia);
  return (
    <View style={styles.clima}>
      <View style={styles.climaFila}>
        <View style={styles.climaIcono}>
          <Ionicons name={desc.icono} size={30} color="#FFD166" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.climaTemp}>
            {Math.round(clima.tempActual ?? analisis.tDia)}°
            <Text style={styles.climaDesc}> {desc.texto}</Text>
          </Text>
          <Pressable onPress={onCiudad} hitSlop={8} style={styles.ciudad} accessibilityRole="button" accessibilityLabel="Cambiar ciudad">
            <Ionicons name="location" size={13} color={ACENTO} />
            <Text style={styles.ciudadTexto}>{ciudad ? ciudad.nombre : "Elige tu ciudad"}</Text>
            <Ionicons name="chevron-down" size={13} color={ACENTO} />
          </Pressable>
        </View>
        <Pressable onPress={onRefrescar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Actualizar clima">
          {cargando ? <ActivityIndicator color={colors.textMuted} size="small" /> : <Ionicons name="refresh" size={18} color={colors.textMuted} />}
        </Pressable>
      </View>
      <View style={styles.climaDatos}>
        <Dato icono="thermometer-outline" texto={`${Math.round(clima.tempAparenteMin)}° / ${Math.round(clima.tempAparenteMax)}°`} sub="sensación" />
        <Dato icono="umbrella-outline" texto={`${Math.round(clima.probLluvia)}%`} sub="lluvia" />
        <Dato icono="sunny-outline" texto={`${Math.round(clima.uvMax)}`} sub="UV" />
        <Dato icono="flame-outline" texto={`${analisis.abrigoRequerido}/5`} sub="abrigo" />
      </View>
      <Text style={styles.frase}>
        {clima.supuesto
          ? ciudad
            ? "Sin conexión: asumo un día templado."
            : "Elige tu ciudad para recomendarte según el clima real."
          : fraseDelDia(clima, analisis)}
        {clima.viejo ? " (último dato guardado)" : ""}
      </Text>
    </View>
  );
}

function Dato({ icono, texto, sub }) {
  return (
    <View style={styles.dato}>
      <Ionicons name={icono} size={15} color={colors.textSecondary} />
      <Text style={styles.datoTexto}>{texto}</Text>
      <Text style={styles.datoSub}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    borderRadius: 24,
    padding: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#2a2a2a",
  },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 30 },
  etiqueta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: ACENTO,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  etiquetaTexto: { color: "#111", fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  corazon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  cuerpo: { flexDirection: "row", alignItems: "center" },
  maniquiBox: { flex: 1.15, alignItems: "center" },
  columna: { flex: 1, gap: 10, paddingLeft: 4 },
  anillo: {
    alignSelf: "flex-start",
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: ACENTO,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(198,168,255,0.08)",
  },
  anilloNum: { color: colors.text, fontSize: 22, fontWeight: "800", lineHeight: 24 },
  anilloPct: { color: colors.textSecondary, fontSize: 9, fontWeight: "600" },
  armonia: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: "rgba(198,168,255,0.12)",
  },
  armoniaTexto: { color: ACENTO, fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  piezas: { gap: 8 },
  pieza: { flexDirection: "row", alignItems: "center", gap: 8 },
  piezaTexto: { flex: 1, color: colors.text, fontSize: 12, fontWeight: "500" },
  razones: { gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" },
  razon: { flexDirection: "row", alignItems: "center", gap: 8 },
  razonTexto: { color: colors.textSecondary, fontSize: 12.5, flex: 1 },
  pista: { color: "#555", fontSize: 10, textAlign: "center", marginTop: 8 },
  clima: {
    marginHorizontal: 16,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#262626",
  },
  climaFila: { flexDirection: "row", alignItems: "center", gap: 12 },
  climaIcono: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(255,209,102,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  climaTemp: { color: colors.text, fontSize: 30, fontWeight: "800" },
  climaDesc: { color: colors.textSecondary, fontSize: 14, fontWeight: "500" },
  ciudad: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  ciudadTexto: { color: ACENTO, fontSize: 13, fontWeight: "600" },
  climaDatos: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
  dato: { alignItems: "center", gap: 2, flex: 1 },
  datoTexto: { color: colors.text, fontSize: 14, fontWeight: "700" },
  datoSub: { color: colors.textMuted, fontSize: 10 },
  frase: { color: colors.textSecondary, fontSize: 13, marginTop: 12, lineHeight: 18 },
});
