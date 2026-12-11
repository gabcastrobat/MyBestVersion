import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { avanceMeta, errorMovimiento, pesos } from "../../billetera/calculo";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";
import { montoParaEditar, parseMonto } from "../../utils/montos";
import { BottomSheet } from "../BottomSheet";
import { Boton } from "../Boton";
import { Campo } from "../Campo";

export const ICONOS_BOLSILLO = [
  "wallet-outline",
  "airplane-outline",
  "home-outline",
  "car-outline",
  "school-outline",
  "gift-outline",
  "medkit-outline",
  "game-controller-outline",
  "shirt-outline",
  "phone-portrait-outline",
  "paw-outline",
  "umbrella-outline",
];
export const COLORES_BOLSILLO = [
  "#C6A8FF",
  "#44ff88",
  "#4488ff",
  "#ffaa00",
  "#ff6b6b",
  "#ff6bcb",
  "#3fd8d8",
];

/** Barra de avance hacia la meta del bolsillo (nada si no tiene meta). */
export function BarraMeta({ saldo, meta, color }) {
  const avance = avanceMeta(saldo, meta);
  if (avance === null) return null;
  return (
    <View style={styles.pista} accessibilityLabel={`${Math.round(avance * 100)} % de la meta`}>
      <View style={[styles.relleno, { width: `${avance * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

/**
 * Detalle de un bolsillo: saldo, meta, guardar / sacar plata e historial.
 */
export function HojaBolsillo({
  bolsillo,
  saldo,
  disponible,
  movimientos,
  gastos = [],
  oculto,
  onMover,
  onEditar,
  onEliminar,
  onClose,
}) {
  const [accion, setAccion] = useState("guardar");
  const [monto, setMonto] = useState("");
  const [error, setError] = useState("");

  // Al abrir otro bolsillo, arranca limpio
  useEffect(() => {
    setAccion("guardar");
    setMonto("");
    setError("");
  }, [bolsillo?.id]);

  if (!bolsillo) return null;
  const ver = (n) => (oculto ? "$ ••••" : pesos(n));
  const maximo = accion === "guardar" ? Math.max(0, disponible) : saldo;

  async function mover() {
    const valor = parseMonto(monto);
    const err = errorMovimiento({ tipo: accion, monto: valor, disponible, saldo });
    if (err) return setError(err);
    try {
      await onMover(bolsillo.id, accion, valor);
      setMonto("");
      setError("");
    } catch (e) {
      setError(e.message || "No se pudo mover la plata");
    }
  }

  function confirmarEliminar() {
    const extra = saldo > 0 ? ` Sus ${pesos(saldo)} vuelven a tu disponible.` : "";
    Alert.alert("Eliminar bolsillo", `¿Borrar "${bolsillo.nombre}"?${extra}`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: () => onEliminar(bolsillo.id) },
    ]);
  }

  // Lo que entró, salió y se pagó desde este bolsillo
  const historial = [
    ...movimientos
      .filter((m) => m.bolsilloId === bolsillo.id)
      .map((m) => ({ ...m, texto: m.tipo === "sacar" ? "Sacaste" : "Guardaste" })),
    ...gastos
      .filter((g) => g.bolsilloId === bolsillo.id)
      .map((g) => ({ id: `g-${g.id}`, tipo: "gasto", monto: g.monto, fecha: g.fecha, texto: g.descripcion })),
  ]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .slice(0, 10);
  const faltan = bolsillo.meta ? bolsillo.meta - saldo : 0;

  return (
    <BottomSheet visible onClose={onClose} style={styles.hojaAlta}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={styles.cabecera}>
          <View style={[styles.iconoGrande, { backgroundColor: bolsillo.color + "22" }]}>
            <Ionicons name={bolsillo.icono} size={26} color={bolsillo.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.nombre}>{bolsillo.nombre}</Text>
            <Text style={styles.saldo}>{ver(saldo)}</Text>
          </View>
          <TouchableOpacity
            onPress={() => onEditar(bolsillo.id)}
            style={styles.iconoBtn}
            accessibilityRole="button"
            accessibilityLabel="Editar bolsillo"
          >
            <Ionicons name="create-outline" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {bolsillo.meta ? (
          <View style={styles.metaCaja}>
            <BarraMeta saldo={saldo} meta={bolsillo.meta} color={bolsillo.color} />
            <Text style={styles.metaTexto}>
              {faltan > 0
                ? `Te faltan ${ver(faltan)} para tu meta de ${ver(bolsillo.meta)}`
                : `¡Llegaste a tu meta de ${ver(bolsillo.meta)}!`}
            </Text>
          </View>
        ) : null}

        <View style={styles.segmento}>
          {[
            { valor: "guardar", texto: "Meter plata", icono: "arrow-down" },
            { valor: "sacar", texto: "Sacar plata", icono: "arrow-up" },
          ].map((o) => (
            <TouchableOpacity
              key={o.valor}
              style={[styles.segBtn, accion === o.valor && styles.segBtnActivo]}
              onPress={() => {
                setAccion(o.valor);
                setError("");
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: accion === o.valor }}
            >
              <Ionicons
                name={o.icono}
                size={16}
                color={accion === o.valor ? colors.onPrimary : colors.textSecondary}
              />
              <Text style={[styles.segTexto, accion === o.valor && styles.segTextoActivo]}>
                {o.texto}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.ayuda}>
          {accion === "guardar"
            ? `Sale de tu disponible (${ver(disponible)})`
            : `Vuelve a tu disponible`}
        </Text>
        <Campo
          placeholder="Monto ($)"
          accessibilityLabel="Monto a mover en pesos"
          value={monto}
          onChangeText={(t) => {
            setMonto(t);
            if (error) setError("");
          }}
          keyboardType="decimal-pad"
          error={error}
        />
        {maximo > 0 ? (
          <TouchableOpacity
            style={styles.todo}
            onPress={() => setMonto(montoParaEditar(maximo))}
            accessibilityRole="button"
          >
            <Text style={styles.todoTexto}>
              {accion === "guardar" ? "Todo lo disponible" : "Sacar todo"} · {ver(maximo)}
            </Text>
          </TouchableOpacity>
        ) : null}
        <Boton titulo={accion === "guardar" ? "Meter al bolsillo" : "Sacar del bolsillo"} onPress={mover} />

        {historial.length ? (
          <>
            <Text style={styles.seccion}>Movimientos</Text>
            {historial.map((m) => (
              <View key={m.id} style={styles.mov}>
                <Ionicons
                  name={m.tipo === "guardar" ? "arrow-down" : m.tipo === "gasto" ? "cart-outline" : "arrow-up"}
                  size={16}
                  color={
                    m.tipo === "guardar" ? colors.success : m.tipo === "gasto" ? colors.danger : colors.warning
                  }
                />
                <Text style={styles.movTexto} numberOfLines={1}>
                  {m.texto} ·{" "}
                  {new Date(m.fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" })}
                </Text>
                <Text style={styles.movMonto}>
                  {m.tipo === "guardar" ? "+" : "−"}
                  {ver(m.monto)}
                </Text>
              </View>
            ))}
          </>
        ) : null}

        <TouchableOpacity style={styles.eliminarBtn} onPress={confirmarEliminar} accessibilityRole="button">
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
          <Text style={styles.eliminarTexto}>Eliminar bolsillo</Text>
        </TouchableOpacity>
        <Boton titulo="Cerrar" variante="texto" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}

/**
 * Crear o editar un bolsillo: nombre, meta opcional, ícono y color.
 * @param {object|null} bolsillo  null = nuevo
 */
export function HojaEditarBolsillo({ visible, bolsillo, onGuardar, onClose }) {
  const [nombre, setNombre] = useState("");
  const [meta, setMeta] = useState("");
  const [icono, setIcono] = useState(ICONOS_BOLSILLO[0]);
  const [color, setColor] = useState(COLORES_BOLSILLO[0]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setNombre(bolsillo?.nombre ?? "");
    setMeta(bolsillo?.meta ? montoParaEditar(bolsillo.meta) : "");
    setIcono(bolsillo?.icono ?? ICONOS_BOLSILLO[0]);
    setColor(bolsillo?.color ?? COLORES_BOLSILLO[0]);
    setError("");
  }, [visible, bolsillo]);

  async function guardar() {
    if (!nombre.trim()) return setError("Ponle un nombre al bolsillo");
    let valorMeta = null;
    if (meta.trim()) {
      valorMeta = parseMonto(meta);
      if (!Number.isFinite(valorMeta) || valorMeta <= 0)
        return setError("La meta debe ser un monto mayor que 0, o déjala vacía");
    }
    try {
      await onGuardar({ nombre: nombre.trim(), meta: valorMeta, icono, color });
    } catch (e) {
      setError(e.message || "No se pudo guardar el bolsillo");
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      titulo={bolsillo ? "Editar bolsillo" : "Nuevo bolsillo"}
      style={styles.hojaAlta}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Campo
          placeholder="Nombre (ej: Viaje, Arriendo, Emergencias)"
          accessibilityLabel="Nombre del bolsillo"
          value={nombre}
          maxLength={30}
          onChangeText={(t) => {
            setNombre(t);
            if (error) setError("");
          }}
        />
        <Campo
          placeholder="Meta (opcional, ej: 2.000.000)"
          accessibilityLabel="Meta del bolsillo en pesos"
          value={meta}
          onChangeText={(t) => {
            setMeta(t);
            if (error) setError("");
          }}
          keyboardType="decimal-pad"
          error={error}
        />
        <Text style={styles.label}>Ícono</Text>
        <View style={styles.grid}>
          {ICONOS_BOLSILLO.map((i) => (
            <TouchableOpacity
              key={i}
              style={[styles.opcion, icono === i && { borderColor: color, backgroundColor: color + "22" }]}
              onPress={() => setIcono(i)}
              accessibilityRole="radio"
              accessibilityState={{ selected: icono === i }}
              accessibilityLabel={i.replace("-outline", "")}
            >
              <Ionicons name={i} size={20} color={icono === i ? color : colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.label}>Color</Text>
        <View style={styles.grid}>
          {COLORES_BOLSILLO.map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.colorBtn, { backgroundColor: c }, color === c && styles.colorActivo]}
              onPress={() => setColor(c)}
              accessibilityRole="radio"
              accessibilityState={{ selected: color === c }}
              accessibilityLabel={`Color ${c}`}
            />
          ))}
        </View>
        <Boton titulo={bolsillo ? "Guardar cambios" : "Crear bolsillo"} onPress={guardar} />
        <Boton titulo="Cancelar" variante="texto" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hojaAlta: { maxHeight: "92%" },
  cabecera: { flexDirection: "row", alignItems: "center", gap: espacio.md, marginBottom: espacio.lg },
  iconoGrande: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  nombre: { ...tipo.subtitulo, color: colors.textSecondary },
  saldo: { ...tipo.grande, color: colors.text },
  iconoBtn: { padding: espacio.sm },
  metaCaja: { marginBottom: espacio.lg },
  metaTexto: { ...tipo.pie, color: colors.textSecondary, marginTop: espacio.sm },
  pista: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.input,
    overflow: "hidden",
  },
  relleno: { height: "100%", borderRadius: 4 },
  segmento: {
    flexDirection: "row",
    backgroundColor: colors.input,
    borderRadius: 12,
    padding: espacio.xs,
    marginBottom: espacio.sm,
  },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
  },
  segBtnActivo: { backgroundColor: colors.primary },
  segTexto: { color: colors.textSecondary, fontWeight: "600", fontSize: 14 },
  segTextoActivo: { color: colors.onPrimary },
  ayuda: { ...tipo.pie, color: colors.textSecondary, marginBottom: espacio.sm },
  todo: { alignSelf: "flex-start", marginTop: -4, marginBottom: espacio.md, minHeight: 32, justifyContent: "center" },
  todoTexto: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  seccion: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginTop: espacio.md,
    marginBottom: espacio.sm,
  },
  mov: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    paddingVertical: espacio.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.input,
  },
  movTexto: { ...tipo.cuerpo, color: colors.text, flex: 1 },
  movMonto: { ...tipo.subtitulo, color: colors.text },
  eliminarBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.sm,
    minHeight: 48,
    marginTop: espacio.md,
  },
  eliminarTexto: { color: colors.danger, fontSize: 15, fontWeight: "600" },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.sm, marginTop: espacio.xs },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.lg },
  opcion: {
    width: 44,
    height: 44,
    borderRadius: radio.control,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  colorBtn: { width: 36, height: 36, borderRadius: 18 },
  colorActivo: { borderWidth: 3, borderColor: colors.text },
});
