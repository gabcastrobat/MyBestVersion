import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { MOMENTOS, sumarItems } from "../src/comida/calculos";
import { consejoDelDia, mensajeCuyComida } from "../src/comida/cuy";
import { EditorMetas } from "../src/components/comida/EditorMetas";
import { RegistrarComida } from "../src/components/comida/RegistrarComida";
import { ResumenDia } from "../src/components/comida/ResumenDia";
import { TarjetaAgua } from "../src/components/comida/TarjetaAgua";
import { TarjetaAyuno } from "../src/components/comida/TarjetaAyuno";
import { TarjetaPeso } from "../src/components/comida/TarjetaPeso";
import { EstadoError } from "../src/components/EstadoError";
import { colors } from "../src/constants/colors";
import { useComida } from "../src/hooks/useComida";
import { hoy, sumarDias } from "../src/utils/fechas";

const CUY = {
  agua: require("../assets/images/cuy/agua.jpg"),
  cuerda: require("../assets/images/cuy/cuerda.jpg"),
  pesas: require("../assets/images/cuy/pesas.jpg"),
  boxeando: require("../assets/images/cuy/boxeando.jpg"),
};

function etiquetaFecha(fecha) {
  if (fecha === hoy()) return "Hoy";
  if (fecha === sumarDias(hoy(), -1)) return "Ayer";
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

export default function ComidaScreen() {
  const c = useComida();
  // null = cerrado; "nueva" = registrar; objeto = editando esa comida
  const [hoja, setHoja] = useState(null);
  const [verMetas, setVerMetas] = useState(false);
  // Última comida guardada: el cuy reacciona a ella hasta que cambies algo
  const [ultima, setUltima] = useState(null);

  if (c.error)
    return (
      <EstadoError
        mensaje="No se pudo cargar tu diario de comidas."
        onReintentar={c.reintentar}
      />
    );
  if (c.cargando) {
    return (
      <View style={[styles.container, styles.centro]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const { metas, perfil, ayuno, pesos } = c.comida;
  const cuy = mensajeCuyComida({
    dia: c.dia,
    totales: c.totales,
    metas,
    ultima,
  });

  async function guardarComida(datos) {
    if (hoja && hoja !== "nueva") {
      await c.editarComida(hoja.id, datos);
      setUltima(null);
    } else {
      const { guardada } = await c.agregarComida(datos);
      setUltima(guardada);
    }
    setHoja(null);
  }

  function opcionesComida(m) {
    Alert.alert(m.nombre, `${Math.round(sumarItems(m.items).calorias)} kcal`, [
      { text: "Editar", onPress: () => setHoja(m) },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () => {
          setUltima(null);
          c.eliminarComida(m.id);
        },
      },
      { text: "Cancelar", style: "cancel" },
    ]);
  }

  const porMomento = Object.keys(MOMENTOS)
    .map((k) => ({ k, comidas: c.dia.comidas.filter((m) => m.momento === k) }))
    .filter((g) => g.comidas.length > 0);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Selector de día */}
        <View style={styles.dias}>
          <TouchableOpacity
            onPress={() => c.setFecha(sumarDias(c.fecha, -1))}
            style={styles.flecha}
            accessibilityLabel="Día anterior"
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.fecha}>{etiquetaFecha(c.fecha)}</Text>
          <TouchableOpacity
            onPress={() => !c.esHoy && c.setFecha(sumarDias(c.fecha, 1))}
            style={[styles.flecha, c.esHoy && { opacity: 0.3 }]}
            disabled={c.esHoy}
            accessibilityLabel="Día siguiente"
          >
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setVerMetas(true)}
            style={styles.metasBtn}
            accessibilityLabel="Editar metas"
          >
            <Ionicons name="options-outline" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* El cuy compañero */}
        <View style={styles.cuy}>
          <Image
            source={CUY[cuy.img]}
            style={styles.cuyImg}
            contentFit="cover"
          />
          <View style={styles.cuyInfo}>
            <Text style={styles.cuyTitulo}>{cuy.titulo}</Text>
            <Text style={styles.cuyTexto}>{cuy.texto}</Text>
          </View>
        </View>

        {!perfil && c.esHoy ? (
          <TouchableOpacity
            style={styles.configurar}
            onPress={() => setVerMetas(true)}
            accessibilityRole="button"
          >
            <Ionicons
              name="calculator-outline"
              size={18}
              color={colors.success}
            />
            <Text style={styles.configurarTexto}>
              Calcula tus metas reales (ahora usas 2000 kcal por defecto)
            </Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ) : null}

        <ResumenDia totales={c.totales} metas={metas} />

        {/* Comidas del día */}
        <Text style={styles.seccion}>Comidas</Text>
        {porMomento.length === 0 ? (
          <Text style={styles.vacio}>
            {c.esHoy
              ? "Aún no registras nada hoy. Toca el botón de abajo y toma una foto."
              : "Ese día no registraste comidas."}
          </Text>
        ) : (
          porMomento.map(({ k, comidas }) => (
            <View key={k} style={styles.grupo}>
              <View style={styles.grupoTop}>
                <Ionicons
                  name={MOMENTOS[k].icono}
                  size={16}
                  color={colors.textSecondary}
                />
                <Text style={styles.grupoTitulo}>{MOMENTOS[k].nombre}</Text>
                <Text style={styles.grupoKcal}>
                  {Math.round(
                    sumarItems(comidas.flatMap((m) => m.items)).calorias,
                  )}{" "}
                  kcal
                </Text>
              </View>
              {comidas.map((m) => {
                const t = sumarItems(m.items);
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={styles.comida}
                    onPress={() => opcionesComida(m)}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.nombre}, ${Math.round(t.calorias)} kilocalorías. Opciones`}
                  >
                    <View style={styles.comidaInfo}>
                      <Text style={styles.comidaNombre} numberOfLines={1}>
                        {m.origen === "foto" ? "📷 " : ""}
                        {m.nombre}
                      </Text>
                      <Text style={styles.comidaMacros}>
                        P {Math.round(t.proteina)} · C{" "}
                        {Math.round(t.carbohidratos)} · G {Math.round(t.grasa)}
                      </Text>
                    </View>
                    <Text style={styles.comidaKcal}>
                      {Math.round(t.calorias)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))
        )}

        <TarjetaAgua
          aguaMl={c.dia.aguaMl}
          metaMl={metas.aguaMl}
          vasoMl={metas.vasoMl}
          onSumar={c.sumarAgua}
        />

        {c.esHoy ? (
          <TarjetaAyuno
            ayuno={ayuno}
            metaHoras={metas.ayunoHoras}
            ahora={c.ahora}
            onIniciar={c.iniciarAyuno}
            onTerminar={c.terminarAyuno}
            onCancelar={c.cancelarAyuno}
          />
        ) : null}

        {c.esHoy ? (
          <TarjetaPeso pesos={pesos} onRegistrar={c.registrarPeso} />
        ) : null}

        <View style={styles.consejo}>
          <Ionicons name="bulb-outline" size={18} color={colors.warning} />
          <Text style={styles.consejoTexto}>{consejoDelDia(c.fecha)}</Text>
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setHoja("nueva")}
        accessibilityRole="button"
        accessibilityLabel="Registrar comida"
      >
        <Ionicons name="camera" size={22} color={colors.onPrimary} />
        <Text style={styles.fabTexto}>Registrar comida</Text>
      </TouchableOpacity>

      {hoja ? (
        <RegistrarComida
          key={hoja === "nueva" ? "nueva" : hoja.id}
          visible
          editando={hoja === "nueva" ? null : hoja}
          recientes={c.recientes}
          onCerrar={() => setHoja(null)}
          onGuardar={guardarComida}
        />
      ) : null}

      {verMetas ? (
        <EditorMetas
          visible
          metas={metas}
          perfil={perfil}
          onCerrar={() => setVerMetas(false)}
          onGuardar={async (m, p) => {
            await c.guardarMetas(m, p);
            setVerMetas(false);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centro: { justifyContent: "center", alignItems: "center" },
  content: { padding: 16, paddingBottom: 110 },
  dias: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  flecha: { padding: 10 },
  fecha: {
    flex: 1,
    textAlign: "center",
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  metasBtn: { padding: 10, marginLeft: 4 },
  cuy: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  cuyImg: { width: 52, height: 52, borderRadius: 12 },
  cuyInfo: { flex: 1 },
  cuyTitulo: { color: colors.text, fontWeight: "700", fontSize: 15 },
  cuyTexto: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  configurar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.success + "14",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    minHeight: 48,
  },
  configurarTexto: { flex: 1, color: colors.text, fontSize: 13 },
  seccion: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
    marginTop: 4,
    marginBottom: 10,
  },
  vacio: { color: colors.textSecondary, fontSize: 13, marginBottom: 14 },
  grupo: { marginBottom: 12 },
  grupoTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  grupoTitulo: { flex: 1, color: colors.textSecondary, fontWeight: "600" },
  grupoKcal: { color: colors.textSecondary, fontSize: 12 },
  comida: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
    marginBottom: 6,
    minHeight: 56,
  },
  comidaInfo: { flex: 1 },
  comidaNombre: { color: colors.text, fontSize: 15, fontWeight: "500" },
  comidaMacros: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  comidaKcal: { color: colors.text, fontWeight: "700", fontSize: 16 },
  consejo: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
  },
  consejoTexto: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  fab: {
    position: "absolute",
    bottom: 20,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.success,
    borderRadius: 28,
    paddingHorizontal: 22,
    minHeight: 52,
    elevation: 4,
  },
  fabTexto: { color: colors.onPrimary, fontWeight: "700", fontSize: 15 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
