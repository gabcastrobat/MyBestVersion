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
import { Boton } from "../src/components/Boton";
import { BottomSheet } from "../src/components/BottomSheet";
import { Campo } from "../src/components/Campo";
import { ConfigurarComida } from "../src/components/comida/Configurar";
import { RegistrarComida } from "../src/components/comida/Registrar";
import {
  ResumenCalorias,
  TarjetaAgua,
  TarjetaAyuno,
  TarjetaPeso,
} from "../src/components/comida/Tarjetas";
import { mensajeCuyComida } from "../src/comida/ia";
import { colors } from "../src/constants/colors";
import { useComida } from "../src/hooks/useComida";
import { MOMENTOS } from "../src/storage/comida";
import { hoy, sumarDias } from "../src/utils/fechas";

// Comida: contador de calorías y macros con IA (foto o descripción), agua,
// ayuno intermitente y peso. Registrar suma XP en Aventura; nunca resta.

const cuyImg = require("../assets/images/cuy/pesas.jpg");

function nombreDia(fecha) {
  const h = hoy();
  if (fecha === h) return "Hoy";
  if (fecha === sumarDias(h, -1)) return "Ayer";
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "short" });
}

export default function ComidaScreen() {
  const [fecha, setFecha] = useState(hoy());
  const c = useComida(fecha);
  const [registrar, setRegistrar] = useState(null); // null | { inicial? }
  const [config, setConfig] = useState(false);
  const [peso, setPeso] = useState(null); // texto del campo mientras se anota
  const [errorPeso, setErrorPeso] = useState("");

  if (c.cargando) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const metas = c.ajustes?.metas;
  const esHoy = fecha === hoy();
  const restante = metas ? metas.calorias - c.totales.calorias : undefined;

  async function guardarRegistro(borrador) {
    if (registrar?.inicial) await c.actualizar(registrar.inicial.id, borrador);
    else await c.agregar(borrador);
    setRegistrar(null);
  }

  function confirmarBorrar(r) {
    Alert.alert("Eliminar comida", `¿Eliminar "${r.nombre}"?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: () => c.eliminar(r.id) },
    ]);
  }

  async function guardarPeso() {
    try {
      await c.anotarPeso(peso.replace(",", "."));
      setPeso(null);
      setErrorPeso("");
    } catch (e) {
      setErrorPeso(e.message);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Navegación de días */}
        <View style={styles.dias}>
          <TouchableOpacity
            onPress={() => setFecha(sumarDias(fecha, -1))}
            style={styles.flecha}
            accessibilityRole="button"
            accessibilityLabel="Día anterior"
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.diaTexto}>{nombreDia(fecha)}</Text>
          <TouchableOpacity
            onPress={() => !esHoy && setFecha(sumarDias(fecha, 1))}
            style={[styles.flecha, esHoy && { opacity: 0.3 }]}
            disabled={esHoy}
            accessibilityRole="button"
            accessibilityLabel="Día siguiente"
          >
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* El cuy comenta tu día */}
        <View style={styles.cuy}>
          <Image source={cuyImg} style={styles.cuyImg} contentFit="cover" />
          <Text style={styles.cuyTexto}>
            {mensajeCuyComida({ consumido: c.totales.calorias, meta: metas?.calorias, comidas: c.registros.length })}
          </Text>
        </View>

        {!metas ? (
          <View style={styles.configurar}>
            <Text style={styles.configTitulo}>Calcula tus metas</Text>
            <Text style={styles.sub}>
              Con tu edad, altura, peso y actividad calculo tus calorías y macros. Sin dietas
              extremas.
            </Text>
            <Boton titulo="Empezar" onPress={() => setConfig(true)} style={{ marginTop: 12 }} />
          </View>
        ) : null}

        <ResumenCalorias totales={c.totales} metas={metas} onEditar={() => setConfig(true)} />

        {/* Comidas por momento */}
        {Object.entries(MOMENTOS).map(([k, m]) => {
          const lista = c.registros.filter((r) => r.momento === k);
          const kcal = lista.reduce((s, r) => s + r.calorias, 0);
          return (
            <View key={k} style={styles.momento}>
              <View style={styles.momentoCab}>
                <Ionicons name={m.icono} size={18} color={colors.textSecondary} />
                <Text style={styles.momentoTitulo}>{m.nombre}</Text>
                <Text style={styles.sub}>{kcal ? `${kcal} kcal` : ""}</Text>
              </View>
              {lista.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  style={styles.registro}
                  onPress={() => setRegistrar({ inicial: r })}
                  onLongPress={() => confirmarBorrar(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.nombre}, ${r.calorias} kilocalorías`}
                  accessibilityHint="Toca para editar, mantén presionado para eliminar"
                >
                  {r.foto ? (
                    <Image source={{ uri: r.foto }} style={styles.miniatura} contentFit="cover" />
                  ) : (
                    <View style={[styles.miniatura, styles.sinFoto]}>
                      <Ionicons name="restaurant-outline" size={18} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.registroNombre} numberOfLines={1}>
                      {r.nombre}
                    </Text>
                    <Text style={styles.sub}>
                      P {r.proteina} · C {r.carbohidratos} · G {r.grasa}
                    </Text>
                  </View>
                  <Text style={styles.registroKcal}>{r.calorias}</Text>
                </TouchableOpacity>
              ))}
            </View>
          );
        })}

        <TarjetaAgua ml={c.agua} meta={metas?.aguaMl} onSumar={c.sumarAgua} />
        {esHoy ? (
          <TarjetaAyuno
            ayuno={c.ayuno}
            horasPlan={c.ajustes?.ayunoHoras ?? 16}
            onCambiarPlan={(h) => c.guardarAjustes({ ayunoHoras: h })}
            onEmpezar={c.empezarAyuno}
            onTerminar={c.terminarAyuno}
            onCancelar={() =>
              Alert.alert("Cancelar ayuno", "No se guardará en tu historial.", [
                { text: "Seguir ayunando", style: "cancel" },
                { text: "Cancelar ayuno", style: "destructive", onPress: c.cancelarAyuno },
              ])
            }
          />
        ) : null}
        <TarjetaPeso pesos={c.pesos} onAnotar={() => setPeso(String(c.pesos?.at(-1)?.kg ?? ""))} />
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setRegistrar({})}
        accessibilityRole="button"
        accessibilityLabel="Registrar comida"
      >
        <Ionicons name="camera" size={22} color={colors.onPrimary} />
        <Text style={styles.fabTexto}>Registrar</Text>
      </TouchableOpacity>

      {registrar ? (
        <RegistrarComida
          visible
          inicial={registrar.inicial}
          recientes={c.recientes}
          restante={restante}
          onClose={() => setRegistrar(null)}
          onGuardar={guardarRegistro}
        />
      ) : null}

      {config ? (
        <ConfigurarComida
          visible
          ajustes={c.ajustes}
          onClose={() => setConfig(false)}
          onGuardar={c.guardarAjustes}
        />
      ) : null}

      <BottomSheet visible={peso !== null} onClose={() => setPeso(null)} titulo="Peso de hoy">
        <Campo
          label="Kilos"
          value={peso ?? ""}
          onChangeText={setPeso}
          keyboardType="decimal-pad"
          maxLength={5}
          error={errorPeso}
          autoFocus
        />
        <Boton titulo="Guardar" onPress={guardarPeso} />
        <Boton titulo="Cancelar" variante="texto" onPress={() => setPeso(null)} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 110 },
  dias: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  flecha: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  diaTexto: { color: colors.text, fontSize: 17, fontWeight: "700", textTransform: "capitalize" },
  cuy: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  cuyImg: { width: 48, height: 48, borderRadius: 12 },
  cuyTexto: { color: colors.text, fontSize: 13, lineHeight: 18, flex: 1 },
  configurar: {
    backgroundColor: colors.success + "18",
    borderColor: colors.success + "55",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  configTitulo: { color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 4 },
  sub: { color: colors.textSecondary, fontSize: 12 },
  momento: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 12 },
  momentoCab: { flexDirection: "row", alignItems: "center", gap: 8 },
  momentoTitulo: { color: colors.text, fontSize: 15, fontWeight: "700", flex: 1 },
  registro: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, minHeight: 48 },
  miniatura: { width: 44, height: 44, borderRadius: 10 },
  sinFoto: { backgroundColor: colors.input, alignItems: "center", justifyContent: "center" },
  registroNombre: { color: colors.text, fontSize: 14, fontWeight: "600" },
  registroKcal: { color: colors.text, fontSize: 15, fontWeight: "700" },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 28,
    paddingHorizontal: 20,
    height: 56,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fabTexto: { color: colors.onPrimary, fontWeight: "700", fontSize: 15 },
});
