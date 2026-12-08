import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ACENTO, nombrePrenda, ORDEN_TIPOS, TIPOS } from "../../armario/catalogo";
import { colors } from "../../constants/colors";
import { EstadoVacio } from "../EstadoVacio";
import { BotonAccion, Chip, FilaChips, MiniPrenda } from "./ui";

const DIA = 24 * 60 * 60 * 1000;

function diasSinUsar(p) {
  const ref = p.ultimaVezUsada || p.fechaAlta;
  return ref ? Math.floor((Date.now() - new Date(ref).getTime()) / DIA) : 0;
}

export function TabArmario({ armario, acciones }) {
  const { prendas } = armario;
  const { width } = useWindowDimensions();
  const [filtro, setFiltro] = useState("TODAS");
  // Modo "elige la prenda protagonista": tocar una prenda arma outfits con ella
  const [eligiendo, setEligiendo] = useState(false);
  const columnas = width > 700 ? 5 : 3;
  const tam = Math.floor((Math.min(width, 900) - 32 - (columnas - 1) * 10) / columnas);

  const stats = useMemo(() => {
    const activas = prendas.filter((p) => (p.estado || "ACTIVA") === "ACTIVA");
    return {
      total: prendas.length,
      activas: activas.length,
      lavando: prendas.filter((p) => p.estado === "LAVANDO").length,
      olvidadas: activas.filter((p) => diasSinUsar(p) > 30).length,
      ejemplos: prendas.filter((p) => p.ejemplo).length,
    };
  }, [prendas]);

  const visibles = useMemo(() => {
    if (filtro === "TODAS") return prendas;
    if (filtro === "OLVIDADAS") return prendas.filter((p) => (p.estado || "ACTIVA") === "ACTIVA" && diasSinUsar(p) > 30);
    if (filtro === "LAVANDO") return prendas.filter((p) => p.estado === "LAVANDO");
    return prendas.filter((p) => p.tipo === filtro);
  }, [prendas, filtro]);

  const grupos = useMemo(() => {
    if (filtro !== "TODAS") return [{ id: filtro, items: visibles }];
    return ORDEN_TIPOS.map((id) => ({ id, items: visibles.filter((p) => p.tipo === id) })).filter((g) => g.items.length);
  }, [visibles, filtro]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <View style={styles.stats}>
          <Stat num={stats.activas} texto="activas" icono="shirt-outline" />
          <Stat num={stats.lavando} texto="lavando" icono="water-outline" />
          <Stat num={stats.olvidadas} texto="olvidadas" icono="time-outline" alerta={stats.olvidadas > 0} />
        </View>

        {prendas.length ? (
          <View style={styles.acciones}>
            <Pressable
              onPress={() => setEligiendo((e) => !e)}
              style={[styles.accion, eligiendo && { backgroundColor: ACENTO, borderColor: ACENTO }]}
              accessibilityRole="button"
              accessibilityState={{ selected: eligiendo }}
            >
              <Ionicons name={eligiendo ? "close" : "sparkles-outline"} size={18} color={eligiendo ? "#111" : ACENTO} />
              <Text style={[styles.accionTexto, eligiendo && { color: "#111" }]}>{eligiendo ? "Cancelar" : "Armar con una prenda"}</Text>
            </Pressable>
            <Pressable onPress={acciones.mejorarArmario} style={styles.accion} accessibilityRole="button">
              <Ionicons name="bag-handle-outline" size={18} color={ACENTO} />
              <Text style={styles.accionTexto}>Mejorar mi armario</Text>
            </Pressable>
          </View>
        ) : null}
        {eligiendo ? <Text style={styles.pista}>Toca la prenda que quieres lucir y te armo los outfits a su alrededor.</Text> : null}

        {stats.ejemplos > 0 ? (
          <View style={styles.banner}>
            <Ionicons name="flask-outline" size={18} color={ACENTO} />
            <Text style={styles.bannerTexto}>Estás viendo {stats.ejemplos} prendas de ejemplo.</Text>
            <Pressable onPress={armario.quitarEjemplos} hitSlop={8} accessibilityRole="button">
              <Text style={styles.bannerAccion}>Quitar</Text>
            </Pressable>
          </View>
        ) : null}

        <FilaChips style={{ paddingVertical: 6 }}>
          <Chip compacto texto="Todas" activo={filtro === "TODAS"} onPress={() => setFiltro("TODAS")} />
          {ORDEN_TIPOS.map((id) => (
            <Chip key={id} compacto texto={TIPOS[id].plural} activo={filtro === id} onPress={() => setFiltro(id)} />
          ))}
          <Chip compacto icono="time-outline" texto="Olvidadas" activo={filtro === "OLVIDADAS"} onPress={() => setFiltro("OLVIDADAS")} />
          <Chip compacto icono="water-outline" texto="Lavando" activo={filtro === "LAVANDO"} onPress={() => setFiltro("LAVANDO")} />
        </FilaChips>

        {prendas.length === 0 ? (
          <View style={{ paddingHorizontal: 24 }}>
            <EstadoVacio icono="shirt-outline" titulo="Tu armario está vacío" subtitulo="Toma una foto de tu primera prenda." />
          </View>
        ) : grupos.length === 0 ? (
          <EstadoVacio icono="search-outline" titulo="Nada con este filtro" />
        ) : (
          grupos.map((g) => (
            <View key={g.id}>
              <Text style={styles.grupo}>
                {TIPOS[g.id]?.plural || (g.id === "OLVIDADAS" ? "Sin usar hace más de 30 días" : "Lavando")}
                <Text style={styles.grupoNum}>  {g.items.length}</Text>
              </Text>
              <View style={styles.grilla}>
                {g.items.map((p) => (
                  <Pressable
                    key={p.id}
                    style={({ pressed }) => [{ width: tam, opacity: pressed ? 0.7 : 1 }]}
                    onPress={() => {
                      if (eligiendo) {
                        setEligiendo(false);
                        acciones.armarCon(p);
                      } else acciones.editarPrenda(p);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={eligiendo ? `${nombrePrenda(p)}. Armar outfits` : `${nombrePrenda(p)}. Editar`}
                  >
                    <View style={p.estado && p.estado !== "ACTIVA" ? { opacity: 0.4 } : null}>
                      <MiniPrenda prenda={p} tam={tam} radio={18} />
                    </View>
                    {p.estado === "LAVANDO" ? (
                      <View style={styles.badge}>
                        <Ionicons name="water" size={12} color="#111" />
                      </View>
                    ) : null}
                    <Text style={styles.nombre} numberOfLines={1}>
                      {nombrePrenda(p)}
                    </Text>
                    <Text style={styles.usos}>
                      {p.vecesUsada ? `${p.vecesUsada} uso${p.vecesUsada === 1 ? "" : "s"}` : "Sin estrenar"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
      <View style={styles.fab}>
        <BotonAccion titulo="Agregar prenda" icono="camera" onPress={acciones.nuevaPrenda} style={styles.fabBtn} />
      </View>
    </View>
  );
}

function Stat({ num, texto, icono, alerta }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icono} size={16} color={alerta ? colors.warning : ACENTO} />
      <Text style={styles.statNum}>{num}</Text>
      <Text style={styles.statTexto}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 6 },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 12,
    gap: 2,
    borderWidth: 1,
    borderColor: "#262626",
  },
  statNum: { color: colors.text, fontSize: 22, fontWeight: "800" },
  statTexto: { color: colors.textMuted, fontSize: 11 },
  acciones: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginTop: 12 },
  accion: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#2c2c2c",
  },
  accionTexto: { color: colors.text, fontSize: 13, fontWeight: "700" },
  pista: { color: ACENTO, fontSize: 12, paddingHorizontal: 16, marginTop: 8 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "rgba(198,168,255,0.1)",
  },
  bannerTexto: { flex: 1, color: colors.textSecondary, fontSize: 13 },
  bannerAccion: { color: ACENTO, fontWeight: "700", fontSize: 13 },
  grupo: { color: colors.text, fontSize: 15, fontWeight: "700", paddingHorizontal: 16, marginTop: 18, marginBottom: 10 },
  grupoNum: { color: colors.textMuted, fontWeight: "500" },
  grilla: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 16 },
  nombre: { color: colors.text, fontSize: 12, fontWeight: "600", marginTop: 6 },
  usos: { color: colors.textMuted, fontSize: 10, marginTop: 1 },
  badge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#9CC3E6",
    alignItems: "center",
    justifyContent: "center",
  },
  fab: { position: "absolute", left: 16, right: 16, bottom: 16 },
  fabBtn: {
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});
