import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EditorBitacora } from "../src/components/bitacoras/EditorBitacora";
import { ResumenSemana } from "../src/components/bitacoras/ResumenSemana";
import { TarjetaBitacora } from "../src/components/bitacoras/TarjetaBitacora";
import { TarjetaRecordatorio } from "../src/components/bitacoras/TarjetaRecordatorio";
import { etiquetaDia } from "../src/components/bitacoras/utiles";
import { EstadoVacio } from "../src/components/EstadoVacio";
import { ETIQUETA_POR_CLAVE } from "../src/constants/bitacoras";
import { colors } from "../src/constants/colors.js";
import { useBitacoras } from "../src/hooks/useBitacoras";
import { hoy } from "../src/utils/fechas";

// Sin tildes y en minúsculas: así "dia" encuentra "día"
function normalizar(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default function BitacorasScreen() {
  const { bitacoras, cargando, agregar, editar, eliminar } = useBitacoras();
  const [editorVisible, setEditorVisible] = useState(false);
  // null = nueva entrada; una entrada = editando esa
  const [editando, setEditando] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [diaFiltro, setDiaFiltro] = useState(null);
  const router = useRouter();
  // ?nueva=1 llega desde el recordatorio nocturno: abre el editor directo
  const { nueva } = useLocalSearchParams();

  useEffect(() => {
    if (nueva !== "1" || cargando) return;
    setEditando(null);
    setDiaFiltro(null);
    setEditorVisible(true);
    // Se limpia para que no se vuelva a abrir al regresar a la pantalla
    router.setParams({ nueva: undefined });
  }, [nueva, cargando, router]);

  // Lista filtrada y agrupada por día para la SectionList
  const secciones = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const filtradas = bitacoras.filter((b) => {
      if (diaFiltro && b.fecha !== diaFiltro) return false;
      if (!q) return true;
      const etiquetas = b.etiquetas
        .map((e) => ETIQUETA_POR_CLAVE[e]?.nombre ?? "")
        .join(" ");
      return normalizar(`${b.titulo} ${b.texto} ${etiquetas}`).includes(q);
    });
    const grupos = [];
    for (const b of filtradas) {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo?.fecha === b.fecha) ultimo.data.push(b);
      else grupos.push({ fecha: b.fecha, title: etiquetaDia(b.fecha), data: [b] });
    }
    return grupos;
  }, [bitacoras, busqueda, diaFiltro]);

  function abrirNueva() {
    setEditando(null);
    setEditorVisible(true);
  }

  function abrirEntrada(entrada) {
    setEditando(entrada);
    setEditorVisible(true);
  }

  async function guardar(datos) {
    if (editando) await editar(editando.id, datos);
    else await agregar(datos);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    setEditorVisible(false);
  }

  async function eliminarAbierta() {
    if (!editando) return;
    await eliminar(editando.id);
    setEditorVisible(false);
  }

  function confirmarEliminar(entrada) {
    Alert.alert(
      "Eliminar entrada",
      `¿Borrar "${entrada.titulo || entrada.texto.slice(0, 40)}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => eliminar(entrada.id),
        },
      ],
    );
  }

  if (cargando) {
    return (
      <View style={[styles.container, styles.centro]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const hayFiltro = !!busqueda.trim() || !!diaFiltro;
  const escribioHoy = bitacoras.some((b) => b.fecha === hoy());

  return (
    <View style={styles.container}>
      <SectionList
        sections={secciones}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.lista}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <TarjetaRecordatorio />
            {bitacoras.length > 0 ? (
              <>
                <ResumenSemana
                  bitacoras={bitacoras}
                  diaFiltro={diaFiltro}
                  onElegirDia={setDiaFiltro}
                />
                <View style={styles.buscador}>
                  <Ionicons name="search" size={16} color={colors.textMuted} />
                  <TextInput
                    value={busqueda}
                    onChangeText={setBusqueda}
                    placeholder="Buscar en tus bitácoras"
                    placeholderTextColor={colors.textMuted}
                    style={styles.buscadorInput}
                    returnKeyType="search"
                    accessibilityLabel="Buscar en tus bitácoras"
                  />
                  {busqueda ? (
                    <TouchableOpacity
                      onPress={() => setBusqueda("")}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="Borrar búsqueda"
                    >
                      <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>
                {diaFiltro ? (
                  <TouchableOpacity
                    style={styles.filtroDia}
                    onPress={() => setDiaFiltro(null)}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar filtro de ${etiquetaDia(diaFiltro)}`}
                  >
                    <Text style={styles.filtroDiaTexto}>
                      Solo {etiquetaDia(diaFiltro).toLowerCase()}
                    </Text>
                    <Ionicons name="close" size={14} color={colors.onPrimary} />
                  </TouchableOpacity>
                ) : null}
              </>
            ) : null}
          </>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.seccion}>
            <Text style={styles.seccionTitulo}>{section.title}</Text>
            <Text style={styles.seccionCuenta}>
              {section.data.length === 1
                ? "1 entrada"
                : `${section.data.length} entradas`}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <TarjetaBitacora
            entrada={item}
            onPress={() => abrirEntrada(item)}
            onLongPress={() => confirmarEliminar(item)}
          />
        )}
        ListEmptyComponent={
          hayFiltro ? (
            <EstadoVacio
              icono="search-outline"
              titulo="Nada por aquí"
              subtitulo="Prueba con otra palabra o quita el filtro"
            />
          ) : (
            <EstadoVacio
              icono="book-outline"
              titulo="Tu bitácora está en blanco"
              subtitulo="Escribe cómo te fue hoy. Dos líneas bastan."
            />
          )
        }
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={abrirNueva}
        accessibilityRole="button"
      >
        <Ionicons name="create-outline" size={20} color={colors.background} />
        <Text style={styles.fabText}>
          {escribioHoy ? "Nueva entrada" : "Escribir sobre hoy"}
        </Text>
      </TouchableOpacity>

      <EditorBitacora
        visible={editorVisible}
        entrada={editando}
        fechaInicial={diaFiltro ?? undefined}
        onGuardar={guardar}
        onEliminar={eliminarAbierta}
        onCerrar={() => setEditorVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centro: { justifyContent: "center", alignItems: "center" },
  lista: { padding: 16, paddingBottom: 100 },

  buscador: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    marginBottom: 8,
  },
  buscadorInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10 },
  filtroDia: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 4,
  },
  filtroDiaTexto: { color: colors.onPrimary, fontSize: 12, fontWeight: "600" },

  seccion: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 8,
  },
  seccionTitulo: { color: colors.text, fontSize: 14, fontWeight: "700" },
  seccionCuenta: { color: colors.textMuted, fontSize: 12 },

  fab: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: colors.primary,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 8,
  },
  fabText: { color: colors.background, fontWeight: "600", fontSize: 15 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
