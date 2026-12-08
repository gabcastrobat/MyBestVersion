import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ACENTO, ACENTO_2, nombrePrenda } from "../../armario/catalogo";
import { claveOutfit, outfitsConPrenda } from "../../armario/motor";
import {
  buscarProductos,
  evaluarProducto,
  filtrarProductos,
  formatoCOP,
  generoDe,
  necesidades,
  URL_TIENDA,
} from "../../armario/tienda";
import { colors } from "../../constants/colors";
import { BottomSheet } from "../BottomSheet";
import { TarjetaOutfit } from "./Tarjetas";
import { BotonAccion, MiniPrenda, vibrar } from "./ui";

function contextoDe(armario, analisis, paleta) {
  const { clima, historial, valoraciones, ajustes } = armario;
  return { clima, analisis, paleta, historial, valoraciones, ajustes };
}

// ---------------------------------------------------------------------------
// Outfits en torno a una prenda
// ---------------------------------------------------------------------------

/** Todos los outfits de tu armario que lucen una prenda en particular. */
export function HojaOutfitsPrenda({ visible, ancla, armario, analisis, paleta, onClose, onMejorar }) {
  const { prendas, ajustes, favoritos } = armario;
  const [actual, setActual] = useState(0);

  const resultado = useMemo(() => {
    if (!ancla) return null;
    const vigente = prendas.find((p) => p.id === ancla.id) || ancla;
    return outfitsConPrenda(prendas, vigente, { ...contextoDe(armario, analisis, paleta), n: 8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ancla, prendas, analisis, paleta, armario.historial, armario.valoraciones, ajustes]);

  const outfits = resultado?.outfits || [];
  const sel = outfits[Math.min(actual, Math.max(0, outfits.length - 1))];
  const esFavorito = (o) => favoritos.some((f) => f.clave === (o.id || claveOutfit(o.lista)));

  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ maxHeight: "94%" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {ancla ? (
          <View style={styles.cabecera}>
            <MiniPrenda prenda={ancla} tam={52} radio={14} />
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>Outfits en torno a</Text>
              <Text style={styles.titulo} numberOfLines={1}>
                {nombrePrenda(ancla)}
              </Text>
              <Text style={styles.sub}>
                {outfits.length
                  ? `${outfits.length} combinación${outfits.length === 1 ? "" : "es"} con tu armario`
                  : "Aún no se puede combinar"}
              </Text>
            </View>
          </View>
        ) : null}

        {resultado?.sinClima && outfits.length ? (
          <View style={styles.aviso}>
            <Ionicons name="partly-sunny-outline" size={15} color={colors.warning} />
            <Text style={styles.avisoTexto}>No va con el clima de hoy: te los armo pensando en un día templado.</Text>
          </View>
        ) : null}

        {outfits.length ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selector}>
              {outfits.map((o, i) => (
                <Pressable
                  key={o.id}
                  onPress={() => {
                    vibrar();
                    setActual(i);
                  }}
                  style={[styles.opcion, i === actual && styles.opcionActiva]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: i === actual }}
                  accessibilityLabel={`Opción ${i + 1}, ${Math.round(o.puntaje * 100)} por ciento`}
                >
                  <Text style={[styles.opcionNum, i === actual && { color: "#111" }]}>{i + 1}</Text>
                  <View style={styles.opcionPuntos}>
                    {o.lista
                      .filter((p) => p.id !== ancla?.id)
                      .slice(0, 3)
                      .map((p) => (
                        <View key={p.id} style={[styles.punto, { backgroundColor: p.colorPrincipal || "#777" }]} />
                      ))}
                  </View>
                  <Text style={[styles.opcionPct, i === actual && { color: "#111" }]}>{Math.round(o.puntaje * 100)}%</Text>
                </Pressable>
              ))}
            </ScrollView>
            {sel ? (
              <TarjetaOutfit
                outfit={sel}
                ajustes={ajustes}
                esFavorito={esFavorito(sel)}
                onFavorito={armario.favorito}
                alto={300}
                etiqueta={`Opción ${Math.min(actual, outfits.length - 1) + 1}`}
              />
            ) : null}
          </>
        ) : (
          <View style={styles.vacio}>
            <Ionicons name="shirt-outline" size={34} color={colors.textMuted} />
            <Text style={styles.vacioTexto}>
              {resultado?.faltan?.length
                ? `Para combinarla te falta ${resultado.faltan.join(", ")}.`
                : "No encontré combinaciones con tus prendas activas (revisa las que están lavando)."}
            </Text>
          </View>
        )}

        <View style={{ gap: 10, marginTop: 16, marginBottom: 6 }}>
          {onMejorar ? (
            <BotonAccion titulo="Buscar prendas que le combinen" icono="bag-handle-outline" variante="oscuro" onPress={onMejorar} />
          ) : null}
          <Pressable onPress={onClose} style={styles.cerrar} accessibilityRole="button">
            <Text style={styles.cerrarTexto}>Cerrar</Text>
          </Pressable>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// Mejora tu armario (Pilas)
// ---------------------------------------------------------------------------

const MAX_NECESIDADES = 4;
const POR_BUSQUEDA = 10;
const MOSTRAR = 5;

/**
 * Detecta qué le falta a tu armario, busca opciones en Pilas y te muestra
 * cada producto puesto en el maniquí con tu propia ropa.
 */
export function HojaMejorarArmario({ visible, armario, analisis, paleta, onClose }) {
  const { prendas, ajustes } = armario;
  const [estado, setEstado] = useState({ cargando: false, grupos: [], error: "" });
  const [sel, setSel] = useState(null); // { g, i }
  const [agregado, setAgregado] = useState({});

  const lista = useMemo(
    () => necesidades(prendas, ajustes, paleta, analisis).slice(0, MAX_NECESIDADES),
    [prendas, ajustes, paleta, analisis],
  );
  const clave = lista.map((n) => n.consulta).join("|");

  useEffect(() => {
    if (!visible) return undefined;
    const ctl = new AbortController();
    const genero = generoDe(ajustes);
    const contexto = contextoDe(armario, analisis, paleta);
    setEstado({ cargando: true, grupos: [], error: "" });
    setSel(null);
    Promise.all(
      lista.map(async (n) => {
        try {
          const deals = filtrarProductos(
            await buscarProductos(n.consulta, { web: Platform.OS === "web", base: process.env.EXPO_PUBLIC_API_URL ?? "", signal: ctl.signal }),
            genero,
            n,
          ).slice(0, POR_BUSQUEDA);
          const productos = deals
            .map((d) => evaluarProducto(d, n, prendas, contexto))
            .sort((a, b) => b.valor - a.valor)
            .slice(0, MOSTRAR);
          return { necesidad: n, productos };
        } catch (e) {
          if (e?.name === "AbortError") throw e;
          return { necesidad: n, productos: [], error: true };
        }
      }),
    )
      .then((grupos) => {
        setEstado({
          cargando: false,
          grupos,
          error: grupos.length && grupos.every((g) => g.error) ? "Pilas no responde ahora mismo. Intenta más tarde o ábrela directo." : "",
        });
        const primero = grupos.findIndex((g) => g.productos.length);
        if (primero >= 0) setSel({ g: primero, i: 0 });
      })
      .catch(() => {});
    return () => ctl.abort();
    // Solo al abrir (o si cambia lo que hay que buscar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, clave]);

  const elegido = sel ? estado.grupos[sel.g]?.productos[sel.i] : null;

  async function agregar(p) {
    vibrar("exito");
    const { id: _id, tienda: _t, url, ...prenda } = p.prenda;
    await armario.guardar({ ...prenda, origen: url, nombre: prenda.nombre, corregidaPorUsuario: false });
    setAgregado((a) => ({ ...a, [p.deal.id]: true }));
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Mejora tu armario" style={{ maxHeight: "94%" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Analicé tus {prendas.length} prendas y busqué en Pilas lo que más te abriría outfits nuevos. Precios en COP con IVA.
        </Text>

        {estado.cargando ? (
          <View style={styles.cargando}>
            <ActivityIndicator color={ACENTO} />
            <Text style={styles.sub}>Buscando en 37 tiendas…</Text>
          </View>
        ) : null}
        {estado.error ? <Text style={styles.error}>{estado.error}</Text> : null}
        {!estado.cargando && !lista.length ? (
          <View style={styles.vacio}>
            <Ionicons name="checkmark-done-outline" size={34} color={ACENTO} />
            <Text style={styles.vacioTexto}>Tu armario está bien cubierto. Sigue rotando lo que ya tienes.</Text>
          </View>
        ) : null}

        {elegido ? (
          <View style={{ marginTop: 6 }}>
            <TarjetaOutfit
              outfit={elegido.mejor || { lista: [elegido.prenda], superior: elegido.prenda, puntaje: 0, id: elegido.prenda.id }}
              ajustes={ajustes}
              alto={290}
              etiqueta="Así se vería contigo"
            />
            <View style={styles.elegido}>
              <Text style={styles.elegidoTitulo} numberOfLines={2}>
                {elegido.deal.title}
              </Text>
              <Text style={styles.sub}>
                {elegido.deal.storeName} · {formatoCOP(elegido.deal.price?.total)}
                {elegido.deal.discountPct ? `  (-${elegido.deal.discountPct}%)` : ""}
              </Text>
              <Text style={[styles.sub, { color: ACENTO }]}>
                {elegido.nuevos ? `Te abre ${elegido.nuevos} outfit${elegido.nuevos === 1 ? "" : "s"} con lo que ya tienes` : "Combina poco con tu armario actual"}
              </Text>
              <View style={styles.fila}>
                <BotonAccion
                  titulo="Ver en la tienda"
                  icono="open-outline"
                  style={{ flex: 1 }}
                  onPress={() => WebBrowser.openBrowserAsync(elegido.deal.url).catch(() => {})}
                />
                <BotonAccion
                  titulo={agregado[elegido.deal.id] ? "Agregada" : "Ya la tengo"}
                  icono={agregado[elegido.deal.id] ? "checkmark" : "add"}
                  variante="oscuro"
                  style={{ flex: 1 }}
                  deshabilitado={!!agregado[elegido.deal.id]}
                  onPress={() => agregar(elegido)}
                />
              </View>
            </View>
          </View>
        ) : null}

        {estado.grupos.map((g, gi) => (
          <View key={g.necesidad.id} style={{ marginTop: 18 }}>
            <Text style={styles.necesidad}>{g.necesidad.razon}</Text>
            {g.productos.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
                {g.productos.map((p, i) => {
                  const activo = sel?.g === gi && sel?.i === i;
                  return (
                    <Pressable
                      key={p.deal.id}
                      onPress={() => {
                        vibrar();
                        setSel({ g: gi, i });
                      }}
                      style={[styles.producto, activo && { borderColor: ACENTO }]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: activo }}
                      accessibilityLabel={`${p.deal.title}, ${formatoCOP(p.deal.price?.total)}`}
                    >
                      <Image source={{ uri: p.deal.image }} style={styles.productoImg} contentFit="cover" transition={150} />
                      {p.deal.discountPct ? (
                        <View style={styles.descuento}>
                          <Text style={styles.descuentoTexto}>-{p.deal.discountPct}%</Text>
                        </View>
                      ) : null}
                      <View style={{ padding: 8, gap: 2 }}>
                        <Text style={styles.productoTitulo} numberOfLines={2}>
                          {p.deal.title}
                        </Text>
                        <Text style={styles.productoPrecio}>{formatoCOP(p.deal.price?.total)}</Text>
                        <Text style={styles.productoTienda} numberOfLines={1}>
                          {p.deal.storeName} · +{p.nuevos} outfits
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <Text style={styles.sub}>{g.error ? "No pude buscar esto ahora." : "No encontré opciones para tu silueta."}</Text>
            )}
          </View>
        ))}

        <View style={{ gap: 10, marginTop: 18, marginBottom: 6 }}>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(URL_TIENDA).catch(() => {})} style={styles.cerrar} accessibilityRole="link">
            <Text style={[styles.cerrarTexto, { color: ACENTO }]}>Abrir Pilas</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.cerrar} accessibilityRole="button">
            <Text style={styles.cerrarTexto}>Cerrar</Text>
          </Pressable>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  cabecera: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  kicker: { color: ACENTO, fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  titulo: { color: colors.text, fontSize: 18, fontWeight: "800" },
  sub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  aviso: { flexDirection: "row", gap: 8, alignItems: "center", padding: 10, borderRadius: 12, backgroundColor: "rgba(255,170,0,0.1)", marginBottom: 10 },
  avisoTexto: { flex: 1, color: colors.warning, fontSize: 12 },
  selector: { gap: 8, paddingBottom: 12 },
  opcion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#2c2c2c",
  },
  opcionActiva: { backgroundColor: ACENTO, borderColor: ACENTO },
  opcionNum: { color: colors.text, fontWeight: "800", fontSize: 13 },
  opcionPuntos: { flexDirection: "row", gap: 3 },
  punto: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" },
  opcionPct: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  vacio: { alignItems: "center", gap: 10, padding: 24 },
  vacioTexto: { color: colors.textSecondary, fontSize: 14, textAlign: "center", lineHeight: 20 },
  cerrar: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  cerrarTexto: { color: colors.textSecondary, fontSize: 14, fontWeight: "600" },
  intro: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  cargando: { alignItems: "center", gap: 8, paddingVertical: 28 },
  error: { color: colors.danger, fontSize: 13, marginTop: 12 },
  elegido: { marginTop: 10, padding: 12, borderRadius: 16, backgroundColor: colors.card, gap: 2 },
  elegidoTitulo: { color: colors.text, fontSize: 15, fontWeight: "700" },
  fila: { flexDirection: "row", gap: 8, marginTop: 10 },
  necesidad: { color: colors.text, fontSize: 14, fontWeight: "700" },
  producto: { width: 140, borderRadius: 16, overflow: "hidden", backgroundColor: colors.card, borderWidth: 2, borderColor: "transparent" },
  productoImg: { width: "100%", height: 150, backgroundColor: "#f2f2f2" },
  descuento: { position: "absolute", top: 8, left: 8, backgroundColor: ACENTO_2, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  descuentoTexto: { color: "#111", fontSize: 11, fontWeight: "800" },
  productoTitulo: { color: colors.text, fontSize: 12, fontWeight: "600", lineHeight: 15 },
  productoPrecio: { color: colors.text, fontSize: 14, fontWeight: "800", marginTop: 2 },
  productoTienda: { color: colors.textMuted, fontSize: 11 },
});
