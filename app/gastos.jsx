import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BottomSheet } from "../src/components/BottomSheet";
import { Boton } from "../src/components/Boton";
import { Campo } from "../src/components/Campo";
import { EstadoError } from "../src/components/EstadoError";
import { GastosPorCategoria } from "../src/components/GastosPorCategoria";
import { BarrasMeses } from "../src/components/gastos/BarrasMeses";
import { PresupuestoMes } from "../src/components/gastos/PresupuestoMes";
import { colors } from "../src/constants/colors.js";
import { espacio, radio } from "../src/constants/tema";
import { useGastos, usePresupuesto } from "../src/hooks/useGastos";
import { fechaLocal, hoy, inicioSemana, sumarDias } from "../src/utils/fechas";
import { montoParaEditar, parseMonto } from "../src/utils/montos";

const categoriaConfig = {
  Comida: { icon: "fast-food-outline", color: "#ff6b6b" },
  Transporte: { icon: "car-outline", color: "#4488ff" },
  Estudio: { icon: "book-outline", color: "#aa44ff" },
  Ocio: { icon: "game-controller-outline", color: "#ffaa00" },
  Salud: { icon: "medkit-outline", color: "#44ff88" },
  Otro: { icon: "ellipsis-horizontal-outline", color: "#888888" },
};
const categorias = Object.keys(categoriaConfig);

const VISTAS = ["Día", "Semana", "Mes"];

// "YYYY-MM-DD" → Date a medianoche local
function aDate(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
}

/**
 * Rango del periodo que se está viendo. `desplazamiento` 0 = el actual,
 * -1 = el anterior, etc. Devuelve { desde, hasta } en "YYYY-MM-DD"
 * (hasta = primer día que YA NO entra) y el texto para mostrar.
 */
// Solo la primera letra en mayúscula ("Diciembre de 2026", no "De")
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function periodo(vista, desplazamiento) {
  if (vista === "Día") {
    const desde = sumarDias(hoy(), desplazamiento);
    const texto =
      desplazamiento === 0
        ? "Hoy"
        : desplazamiento === -1
          ? "Ayer"
          : mayuscula(
              aDate(desde).toLocaleDateString("es-CO", {
                weekday: "short",
                day: "numeric",
                month: "short",
              }),
            );
    return { desde, hasta: sumarDias(desde, 1), texto };
  }
  if (vista === "Semana") {
    const desde = sumarDias(inicioSemana(), 7 * desplazamiento);
    const fin = sumarDias(desde, 6);
    const corto = (f) =>
      aDate(f).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
    const texto =
      desplazamiento === 0
        ? "Esta semana"
        : desplazamiento === -1
          ? "Semana pasada"
          : `${corto(desde)} – ${corto(fin)}`;
    return { desde, hasta: sumarDias(desde, 7), texto };
  }
  const base = new Date();
  const inicio = new Date(base.getFullYear(), base.getMonth() + desplazamiento, 1);
  const siguiente = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 1);
  const texto = mayuscula(
    inicio.toLocaleDateString("es-CO", { month: "long", year: "numeric" }),
  );
  return { desde: fechaLocal(inicio), hasta: fechaLocal(siguiente), texto };
}

// Fecha del gasto para la lista: en la vista Día solo la hora
function formatFecha(isoString, vista) {
  const d = new Date(isoString);
  const hora = d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  if (vista === "Día") return hora;
  const dia = d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric" });
  return `${dia} · ${hora}`;
}

export default function GastosScreen() {
  const { gastos, error: errorCarga, reintentar, agregar, editar, eliminar } =
    useGastos();
  const { presupuesto, guardar: guardarPresupuesto } = usePresupuesto();
  const [vista, setVista] = useState("Día");
  // Hoja del presupuesto: null = cerrada; si no, el texto del campo
  const [textoPresupuesto, setTextoPresupuesto] = useState(null);
  const [errorPresupuesto, setErrorPresupuesto] = useState("");
  const [desplazamiento, setDesplazamiento] = useState(0);

  // Hoja de nuevo/editar gasto. editando = null → gasto nuevo
  const [hojaVisible, setHojaVisible] = useState(false);
  const [editando, setEditando] = useState(null);
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState("Comida");
  const [fecha, setFecha] = useState(hoy()); // día del gasto, "YYYY-MM-DD"
  const [verCalendario, setVerCalendario] = useState(false);
  const [error, setError] = useState("");

  const montoNumero = parseMonto(monto);
  const montoValido = Number.isFinite(montoNumero) && montoNumero > 0;

  function cambiarVista(v) {
    setVista(v);
    setDesplazamiento(0);
  }

  function abrirNuevo() {
    setEditando(null);
    setDescripcion("");
    setMonto("");
    setCategoria("Comida");
    // Si estás mirando un día pasado, el gasto nuevo va a ese día
    setFecha(vista === "Día" ? periodo("Día", desplazamiento).desde : hoy());
    setVerCalendario(false);
    setError("");
    setHojaVisible(true);
  }

  function abrirEdicion(g) {
    setEditando(g);
    setDescripcion(g.descripcion);
    setMonto(montoParaEditar(g.monto));
    setCategoria(categoriaConfig[g.categoria] ? g.categoria : "Otro");
    setFecha(fechaLocal(new Date(g.fecha)));
    setVerCalendario(false);
    setError("");
    setHojaVisible(true);
  }

  // Fecha ISO a guardar: hoy → ahora mismo; otro día → ese día a la misma
  // hora que tenía (al editar) o al mediodía (nuevo).
  function fechaIso() {
    if (editando) {
      const original = new Date(editando.fecha);
      if (fechaLocal(original) === fecha) return editando.fecha;
      const d = aDate(fecha);
      d.setHours(original.getHours(), original.getMinutes());
      return d.toISOString();
    }
    if (fecha === hoy()) return new Date().toISOString();
    const d = aDate(fecha);
    d.setHours(12, 0, 0, 0);
    return d.toISOString();
  }

  async function guardar() {
    if (!descripcion.trim()) return setError("Escribe en qué gastaste");
    if (!montoValido) return setError("Escribe un monto mayor que 0 (ej: 15000 o 15.000)");
    const datos = {
      descripcion: descripcion.trim(),
      monto: montoNumero,
      categoria,
      fecha: fechaIso(),
    };
    try {
      if (editando) await editar(editando.id, datos);
      else await agregar(datos);
      setHojaVisible(false);
    } catch (e) {
      setError(e.message || "No se pudo guardar el gasto");
    }
  }

  // Borrar un gasto no se puede deshacer: se confirma antes
  function confirmarEliminar() {
    const g = editando;
    if (!g) return;
    const valor = (Number(g.monto) || 0).toLocaleString("es-CO");
    Alert.alert("Eliminar gasto", `¿Borrar "${g.descripcion}" por $${valor}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          await eliminar(g.id);
          setHojaVisible(false);
        },
      },
    ]);
  }

  const { desde, hasta, texto: textoPeriodo } = periodo(vista, desplazamiento);
  const gastosFiltrados = gastos
    .filter((g) => {
      const f = fechaLocal(new Date(g.fecha));
      return f >= desde && f < hasta;
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const total = gastosFiltrados.reduce((s, g) => s + (Number(g.monto) || 0), 0);
  const n = gastosFiltrados.length;

  // Vista Mes: los 6 meses que terminan en el que se ve (o en el actual,
  // si el que se ve es de los últimos 6)
  const meses = [];
  if (vista === "Mes") {
    const fin = desplazamiento > -6 ? 0 : desplazamiento;
    for (let k = fin - 5; k <= fin; k++) {
      const p = periodo("Mes", k);
      const suma = gastos.reduce((s, g) => {
        const f = fechaLocal(new Date(g.fecha));
        return f >= p.desde && f < p.hasta ? s + (Number(g.monto) || 0) : s;
      }, 0);
      meses.push({
        clave: p.desde,
        etiqueta: aDate(p.desde).toLocaleDateString("es-CO", { month: "short" }).replace(".", ""),
        total: suma,
        desplazamiento: k,
      });
    }
  }
  const ahora = new Date();
  const diasRestantes =
    desplazamiento === 0
      ? new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate() - ahora.getDate() + 1
      : null;

  function abrirPresupuesto() {
    setErrorPresupuesto("");
    setTextoPresupuesto(presupuesto ? montoParaEditar(presupuesto) : "");
  }

  async function guardarHojaPresupuesto() {
    const valor = parseMonto(textoPresupuesto ?? "");
    if (!Number.isFinite(valor) || valor <= 0)
      return setErrorPresupuesto("Escribe un monto mayor que 0 (ej: 1.500.000)");
    await guardarPresupuesto(valor);
    setTextoPresupuesto(null);
  }

  if (errorCarga && gastos.length === 0) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <EstadoError
          mensaje="No se pudieron cargar tus gastos. Siguen guardados en el teléfono."
          onReintentar={reintentar}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Selector de vista */}
      <View style={styles.vistasRow}>
        {VISTAS.map((v) => (
          <TouchableOpacity
            key={v}
            style={[styles.vistaBtn, vista === v && styles.vistaBtnActive]}
            onPress={() => cambiarVista(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: vista === v }}
          >
            <Text style={[styles.vistaBtnText, vista === v && styles.vistaBtnTextActive]}>
              {v}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Periodo: anterior / siguiente */}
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
          accessibilityHint={desplazamiento === 0 ? undefined : "Volver al periodo actual"}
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

      {/* Lista (el total y el gráfico van en el header para que hagan scroll) */}
      <FlatList
        data={gastosFiltrados}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.lista}
        ListHeaderComponent={
          <>
            <View style={styles.totalCard}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalMonto}>${total.toLocaleString("es-CO")}</Text>
              <Text style={styles.totalSub}>
                {n} {n === 1 ? "gasto registrado" : "gastos registrados"}
              </Text>
            </View>
            {vista === "Mes" ? (
              <>
                <PresupuestoMes
                  gastado={total}
                  presupuesto={presupuesto}
                  diasRestantes={diasRestantes}
                  onEditar={abrirPresupuesto}
                />
                <BarrasMeses
                  meses={meses}
                  seleccionado={desplazamiento}
                  presupuesto={presupuesto}
                  onElegir={setDesplazamiento}
                />
              </>
            ) : null}
            <GastosPorCategoria gastos={gastosFiltrados} config={categoriaConfig} />
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="wallet-outline" size={52} color={colors.textMuted} />
            <Text style={styles.emptyTitulo}>Sin gastos</Text>
            <Text style={styles.emptySubtitulo}>
              {desplazamiento === 0
                ? "Toca “Nuevo gasto” para registrar el primero"
                : "No registraste gastos en este periodo"}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const cfg = categoriaConfig[item.categoria] || categoriaConfig.Otro;
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => abrirEdicion(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${item.descripcion}, $${(Number(item.monto) || 0).toLocaleString("es-CO")}. Editar`}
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
              <Text style={styles.cardMonto}>
                ${(Number(item.monto) || 0).toLocaleString("es-CO")}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={abrirNuevo} accessibilityRole="button">
        <Ionicons name="add" size={22} color={colors.background} />
        <Text style={styles.fabText}>Nuevo gasto</Text>
      </TouchableOpacity>

      <BottomSheet
        visible={hojaVisible}
        onClose={() => setHojaVisible(false)}
        titulo={editando ? "Editar gasto" : "Nuevo gasto"}
        style={styles.hojaAlta}
      >
        <ScrollView keyboardShouldPersistTaps="handled">
          <Campo
            placeholder="¿En qué gastaste?"
            accessibilityLabel="Descripción del gasto"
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

          <Text style={styles.label}>Día</Text>
          <View style={styles.chipsRow}>
            {[
              { valor: hoy(), texto: "Hoy" },
              { valor: sumarDias(hoy(), -1), texto: "Ayer" },
            ].map((o) => (
              <TouchableOpacity
                key={o.texto}
                style={[styles.chip, fecha === o.valor && styles.chipActivo]}
                onPress={() => setFecha(o.valor)}
                accessibilityRole="radio"
                accessibilityState={{ selected: fecha === o.valor }}
              >
                <Text style={[styles.chipTexto, fecha === o.valor && styles.chipTextoActivo]}>
                  {o.texto}
                </Text>
              </TouchableOpacity>
            ))}
            {(() => {
              const otro = fecha !== hoy() && fecha !== sumarDias(hoy(), -1);
              return (
                <TouchableOpacity
                  style={[styles.chip, otro && styles.chipActivo]}
                  onPress={() => setVerCalendario(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Elegir otro día"
                >
                  <Ionicons
                    name="calendar-outline"
                    size={14}
                    color={otro ? colors.onPrimary : colors.textSecondary}
                  />
                  <Text style={[styles.chipTexto, otro && styles.chipTextoActivo]}>
                    {otro
                      ? aDate(fecha).toLocaleDateString("es-CO", {
                          day: "numeric",
                          month: "short",
                        })
                      : "Otro día"}
                  </Text>
                </TouchableOpacity>
              );
            })()}
          </View>
          {verCalendario && (
            <DateTimePicker
              value={aDate(fecha)}
              mode="date"
              maximumDate={new Date()}
              display={Platform.OS === "ios" ? "inline" : "default"}
              themeVariant="dark"
              onChange={(event, elegida) => {
                // Android: diálogo que se cierra solo. iOS: calendario en
                // línea que se esconde al elegir un día.
                setVerCalendario(false);
                if (event.type === "set" && elegida) setFecha(fechaLocal(elegida));
              }}
            />
          )}

          <Text style={styles.label}>Categoría</Text>
          <View style={styles.categoriasGrid}>
            {categorias.map((c) => {
              const cfg = categoriaConfig[c];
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
                  <Text style={[styles.categoriaBtnText, activa && { color: cfg.color }]}>
                    {c}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Boton titulo={editando ? "Guardar cambios" : "Guardar gasto"} onPress={guardar} />
          {editando ? (
            <TouchableOpacity
              style={styles.eliminarBtn}
              onPress={confirmarEliminar}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={styles.eliminarTexto}>Eliminar gasto</Text>
            </TouchableOpacity>
          ) : null}
          <Boton titulo="Cancelar" variante="texto" onPress={() => setHojaVisible(false)} />
        </ScrollView>
      </BottomSheet>

      <BottomSheet
        visible={textoPresupuesto !== null}
        onClose={() => setTextoPresupuesto(null)}
        titulo="Presupuesto mensual"
      >
        <Text style={styles.ayuda}>
          Cuánto quieres gastar como máximo cada mes. Te avisamos cuánto te queda por día.
        </Text>
        <Campo
          placeholder="Ej: 1.500.000"
          accessibilityLabel="Presupuesto mensual en pesos"
          value={textoPresupuesto ?? ""}
          onChangeText={(t) => {
            setTextoPresupuesto(t);
            if (errorPresupuesto) setErrorPresupuesto("");
          }}
          keyboardType="decimal-pad"
          error={errorPresupuesto}
        />
        <Boton titulo="Guardar" onPress={guardarHojaPresupuesto} />
        {presupuesto ? (
          <TouchableOpacity
            style={styles.eliminarBtn}
            onPress={async () => {
              await guardarPresupuesto(null);
              setTextoPresupuesto(null);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.eliminarTexto}>Quitar presupuesto</Text>
          </TouchableOpacity>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centrado: { justifyContent: "center" },

  vistasRow: {
    flexDirection: "row",
    margin: espacio.lg,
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
  periodoTexto: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },

  lista: { padding: espacio.lg, paddingTop: espacio.sm, paddingBottom: 100 },
  totalCard: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta + 2,
    padding: 20,
    alignItems: "center",
    marginBottom: espacio.lg,
  },
  totalLabel: { color: colors.textSecondary, fontSize: 13, marginBottom: 6 },
  totalMonto: { color: colors.text, fontSize: 34, fontWeight: "700" },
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
  cardMeta: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 3,
    textTransform: "capitalize",
  },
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
  ayuda: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.md },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.sm, marginTop: espacio.xs },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.md },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radio.pastilla,
    backgroundColor: colors.input,
  },
  chipActivo: { backgroundColor: colors.primary },
  chipTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
  chipTextoActivo: { color: colors.onPrimary },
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
