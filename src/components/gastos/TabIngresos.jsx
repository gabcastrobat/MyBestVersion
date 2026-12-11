import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { pesos } from "../../billetera/calculo";
import { colors } from "../../constants/colors";
import { espacio, radio } from "../../constants/tema";
import { useBilletera } from "../../hooks/useBilletera";
import { fechaLocal, hoy } from "../../utils/fechas";
import { montoParaEditar, parseMonto } from "../../utils/montos";
import { formatFecha, isoParaDia, periodo, VISTAS } from "../../utils/periodos";
import { BottomSheet } from "../BottomSheet";
import { Boton } from "../Boton";
import { Campo } from "../Campo";
import { EstadoError } from "../EstadoError";
import { SelectorDia } from "./SelectorDia";

export const categoriaIngreso = {
  Salario: { icon: "briefcase-outline", color: "#44ff88" },
  Freelance: { icon: "laptop-outline", color: "#4488ff" },
  Ventas: { icon: "pricetag-outline", color: "#ffaa00" },
  Regalo: { icon: "gift-outline", color: "#ff6bcb" },
  Reembolso: { icon: "return-down-back-outline", color: "#C6A8FF" },
  Otro: { icon: "ellipsis-horizontal-outline", color: "#888888" },
};
const categorias = Object.keys(categoriaIngreso);

/**
 * Pestaña Ingresos: lo que entra, por día / semana / mes.
 * @param {number} pedirNuevo  cada vez que cambia (y es > 0) abre "Nuevo ingreso"
 */
export function TabIngresos({ pedirNuevo = 0 }) {
  const {
    billetera,
    error: errorCarga,
    reintentar,
    agregarIngreso,
    editarIngreso,
    eliminarIngreso,
  } = useBilletera();
  const ingresos = billetera.ingresos;
  const [vista, setVista] = useState("Mes");
  const [desplazamiento, setDesplazamiento] = useState(0);

  const [hojaVisible, setHojaVisible] = useState(false);
  const [editando, setEditando] = useState(null);
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState("Salario");
  const [fecha, setFecha] = useState(hoy());
  const [error, setError] = useState("");

  const montoNumero = parseMonto(monto);
  const montoValido = Number.isFinite(montoNumero) && montoNumero > 0;

  function abrirNuevo() {
    setEditando(null);
    setDescripcion("");
    setMonto("");
    setCategoria("Salario");
    setFecha(vista === "Día" ? periodo("Día", desplazamiento).desde : hoy());
    setError("");
    setHojaVisible(true);
  }

  useEffect(() => {
    if (pedirNuevo > 0) abrirNuevo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedirNuevo]);

  function abrirEdicion(i) {
    setEditando(i);
    setDescripcion(i.descripcion);
    setMonto(montoParaEditar(i.monto));
    setCategoria(categoriaIngreso[i.categoria] ? i.categoria : "Otro");
    setFecha(fechaLocal(new Date(i.fecha)));
    setError("");
    setHojaVisible(true);
  }

  async function guardar() {
    if (!descripcion.trim()) return setError("Escribe de dónde viene la plata");
    if (!montoValido) return setError("Escribe un monto mayor que 0 (ej: 1.500.000)");
    const datos = {
      descripcion: descripcion.trim(),
      monto: montoNumero,
      categoria,
      fecha: isoParaDia(fecha, editando?.fecha),
    };
    try {
      if (editando) await editarIngreso(editando.id, datos);
      else await agregarIngreso(datos);
      setHojaVisible(false);
    } catch (e) {
      setError(e.message || "No se pudo guardar el ingreso");
    }
  }

  function confirmarEliminar() {
    const i = editando;
    if (!i) return;
    Alert.alert("Eliminar ingreso", `¿Borrar "${i.descripcion}" por ${pesos(i.monto)}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          await eliminarIngreso(i.id);
          setHojaVisible(false);
        },
      },
    ]);
  }

  const { desde, hasta, texto: textoPeriodo } = periodo(vista, desplazamiento);
  const filtrados = ingresos
    .filter((i) => {
      const f = fechaLocal(new Date(i.fecha));
      return f >= desde && f < hasta;
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const total = filtrados.reduce((s, i) => s + (Number(i.monto) || 0), 0);
  const n = filtrados.length;

  if (errorCarga && ingresos.length === 0) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <EstadoError
          mensaje="No se pudieron cargar tus ingresos. Siguen guardados en el teléfono."
          onReintentar={reintentar}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.vistasRow}>
        {VISTAS.map((v) => (
          <TouchableOpacity
            key={v}
            style={[styles.vistaBtn, vista === v && styles.vistaBtnActive]}
            onPress={() => {
              setVista(v);
              setDesplazamiento(0);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: vista === v }}
          >
            <Text style={[styles.vistaBtnText, vista === v && styles.vistaBtnTextActive]}>
              {v}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.periodoRow}>
        <TouchableOpacity
          onPress={() => setDesplazamiento((d) => d - 1)}
          style={styles.flecha}
          accessibilityRole="button"
          accessibilityLabel="Periodo anterior"
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setDesplazamiento(0)}
          disabled={desplazamiento === 0}
          accessibilityRole="button"
        >
          <Text style={styles.periodoTexto}>{textoPeriodo}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setDesplazamiento((d) => Math.min(0, d + 1))}
          disabled={desplazamiento === 0}
          style={[styles.flecha, desplazamiento === 0 && { opacity: 0.3 }]}
          accessibilityRole="button"
          accessibilityLabel="Periodo siguiente"
        >
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filtrados}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.lista}
        ListHeaderComponent={
          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Te entró</Text>
            <Text style={styles.totalMonto}>{pesos(total)}</Text>
            <Text style={styles.totalSub}>
              {n} {n === 1 ? "ingreso registrado" : "ingresos registrados"}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="trending-up-outline" size={52} color={colors.textMuted} />
            <Text style={styles.emptyTitulo}>Sin ingresos</Text>
            <Text style={styles.emptySubtitulo}>
              {desplazamiento === 0
                ? "Registra tu sueldo, una venta o un regalo con “Nuevo ingreso”"
                : "No registraste ingresos en este periodo"}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const cfg = categoriaIngreso[item.categoria] || categoriaIngreso.Otro;
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => abrirEdicion(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${item.descripcion}, ${pesos(item.monto)}. Editar`}
            >
              <View style={[styles.iconBox, { backgroundColor: cfg.color + "22" }]}>
                <Ionicons name={cfg.icon} size={22} color={cfg.color} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardDesc}>{item.descripcion}</Text>
                <Text style={styles.cardMeta}>
                  {item.categoria} · {formatFecha(item.fecha, vista)}
                </Text>
              </View>
              <Text style={[styles.cardMonto, { color: colors.success }]}>
                +{pesos(item.monto)}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={abrirNuevo} accessibilityRole="button">
        <Ionicons name="add" size={22} color={colors.background} />
        <Text style={styles.fabText}>Nuevo ingreso</Text>
      </TouchableOpacity>

      <BottomSheet
        visible={hojaVisible}
        onClose={() => setHojaVisible(false)}
        titulo={editando ? "Editar ingreso" : "Nuevo ingreso"}
        style={styles.hojaAlta}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          <Campo
            placeholder="¿De dónde viene? (ej: Sueldo)"
            accessibilityLabel="Descripción del ingreso"
            value={descripcion}
            onChangeText={(t) => {
              setDescripcion(t);
              if (error) setError("");
            }}
          />
          <Campo
            placeholder="Monto ($)"
            accessibilityLabel="Monto en pesos"
            value={monto}
            onChangeText={(t) => {
              setMonto(t);
              if (error) setError("");
            }}
            keyboardType="decimal-pad"
            error={error}
          />

          <SelectorDia fecha={fecha} onCambiar={setFecha} />

          <Text style={styles.label}>Tipo</Text>
          <View style={styles.categoriasGrid}>
            {categorias.map((c) => {
              const cfg = categoriaIngreso[c];
              const activa = categoria === c;
              return (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.categoriaBtn,
                    activa && { backgroundColor: cfg.color + "33", borderColor: cfg.color },
                  ]}
                  onPress={() => setCategoria(c)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activa }}
                >
                  <Ionicons name={cfg.icon} size={16} color={activa ? cfg.color : colors.textMuted} />
                  <Text style={[styles.categoriaBtnText, activa && { color: cfg.color }]}>{c}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Boton titulo={editando ? "Guardar cambios" : "Guardar ingreso"} onPress={guardar} />
          {editando ? (
            <TouchableOpacity
              style={styles.eliminarBtn}
              onPress={confirmarEliminar}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={styles.eliminarTexto}>Eliminar ingreso</Text>
            </TouchableOpacity>
          ) : null}
          <Boton titulo="Cancelar" variante="texto" onPress={() => setHojaVisible(false)} />
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centrado: { justifyContent: "center" },
  vistasRow: {
    flexDirection: "row",
    marginHorizontal: espacio.lg,
    marginTop: espacio.sm,
    marginBottom: espacio.sm,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: espacio.xs,
  },
  vistaBtn: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
  },
  vistaBtnActive: { backgroundColor: colors.primary },
  vistaBtnText: { color: colors.textSecondary, fontWeight: "600", fontSize: 14 },
  vistaBtnTextActive: { color: colors.onPrimary },
  periodoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: espacio.sm,
  },
  flecha: { padding: espacio.md },
  periodoTexto: { color: colors.text, fontSize: 15, fontWeight: "600" },
  lista: { padding: espacio.lg, paddingTop: espacio.sm, paddingBottom: 100 },
  totalCard: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta + 2,
    padding: 20,
    alignItems: "center",
    marginBottom: espacio.lg,
  },
  totalLabel: { color: colors.textSecondary, fontSize: 13, marginBottom: 6 },
  totalMonto: { color: colors.success, fontSize: 34, fontWeight: "700" },
  totalSub: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: 14,
    marginBottom: 10,
    gap: espacio.md,
    minHeight: 64,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardInfo: { flex: 1 },
  cardDesc: { color: colors.text, fontSize: 15, fontWeight: "500" },
  cardMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 3, textTransform: "capitalize" },
  cardMonto: { color: colors.text, fontSize: 15, fontWeight: "700" },
  emptyBox: { alignItems: "center", paddingVertical: 40, gap: espacio.sm },
  emptyTitulo: { color: colors.text, fontSize: 17, fontWeight: "600" },
  emptySubtitulo: { color: colors.textSecondary, fontSize: 14, textAlign: "center" },
  fab: {
    position: "absolute",
    bottom: 20,
    left: espacio.lg,
    right: espacio.lg,
    backgroundColor: colors.primary,
    borderRadius: radio.tarjeta,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: espacio.lg,
    gap: espacio.sm,
  },
  fabText: { color: colors.background, fontWeight: "600", fontSize: 15 },
  hojaAlta: { maxHeight: "92%" },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.sm, marginTop: espacio.xs },
  categoriasGrid: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.lg },
  categoriaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: espacio.md,
    borderRadius: radio.control,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: "transparent",
  },
  categoriaBtnText: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  eliminarBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.sm,
    minHeight: 48,
  },
  eliminarTexto: { color: colors.danger, fontSize: 15, fontWeight: "600" },
});
