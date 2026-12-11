import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { pesos } from "../../billetera/calculo";
import { fechaDelMes } from "../../billetera/fijos";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";
import { hoy } from "../../utils/fechas";
import { montoParaEditar, parseMonto } from "../../utils/montos";
import { BottomSheet } from "../BottomSheet";
import { Boton } from "../Boton";
import { Campo } from "../Campo";
import { SelectorOrigen } from "./SelectorOrigen";
import { categoriaConfig } from "./TabGastos";

const categorias = Object.keys(categoriaConfig);
// Días más comunes de pago, para no tener que escribir
const DIAS_RAPIDOS = [1, 5, 10, 15, 20, 25, 30];

/**
 * Crear o editar un gasto fijo (arriendo, Netflix, plan del celular...).
 *
 * @param {object|null} fijo       null = nuevo
 * @param {Array}       bolsillos  [{ id, nombre, icono, color, saldo }]
 * @param {Function}    onGuardar  (datos) → Promise; datos.yaPagado solo al crear
 * @param {Function}    onEliminar (id) → Promise
 */
export function HojaFijo({ visible, fijo, bolsillos, onGuardar, onEliminar, onClose }) {
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [dia, setDia] = useState("");
  const [categoria, setCategoria] = useState("Otro");
  const [bolsilloId, setBolsilloId] = useState(null);
  const [avisar, setAvisar] = useState(true);
  const [yaPagado, setYaPagado] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setDescripcion(fijo?.descripcion ?? "");
    setMonto(fijo ? montoParaEditar(fijo.monto) : "");
    setDia(fijo ? String(fijo.dia) : "");
    setCategoria(fijo?.categoria && categoriaConfig[fijo.categoria] ? fijo.categoria : "Otro");
    setBolsilloId(fijo?.bolsilloId && bolsillos.some((b) => b.id === fijo.bolsilloId) ? fijo.bolsilloId : null);
    setAvisar(fijo ? fijo.avisar !== false : true);
    setYaPagado(true);
    setError("");
    // `bolsillos` cambia en cada render: solo importa al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, fijo]);

  const diaNumero = Math.round(Number(dia));
  const diaValido = diaNumero >= 1 && diaNumero <= 31;
  // ¿El día de este mes ya pasó? Solo al crear se pregunta si ya lo pagaste
  const yaLlego = diaValido && fechaDelMes(diaNumero, hoy().slice(0, 7)) <= hoy();

  async function guardar() {
    const valor = parseMonto(monto);
    if (!descripcion.trim()) return setError("Escribe qué pagas (ej: Arriendo)");
    if (!Number.isFinite(valor) || valor <= 0) return setError("Escribe un monto mayor que 0 (ej: 900.000)");
    if (!diaValido) return setError("Elige el día del mes en que pagas (1 a 31)");
    try {
      await onGuardar({
        descripcion: descripcion.trim(),
        monto: valor,
        dia: diaNumero,
        categoria,
        bolsilloId,
        avisar,
        ...(fijo ? {} : { yaPagado }),
      });
    } catch (e) {
      setError(e.message || "No se pudo guardar");
    }
  }

  function confirmarEliminar() {
    Alert.alert(
      "Eliminar gasto fijo",
      `¿Dejar de registrar "${fijo.descripcion}" cada mes? Los gastos que ya quedaron se mantienen.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Eliminar", style: "destructive", onPress: () => onEliminar(fijo.id) },
      ],
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      titulo={fijo ? "Editar gasto fijo" : "Nuevo gasto fijo"}
      style={styles.hojaAlta}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.ayuda}>
          Se registra solo cada mes en tus gastos y te avisamos el día antes.
        </Text>
        <Campo
          placeholder="¿Qué pagas? (ej: Arriendo, Netflix)"
          accessibilityLabel="Descripción del gasto fijo"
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
        />

        <Text style={styles.label}>Día del mes</Text>
        <View style={styles.fila}>
          {DIAS_RAPIDOS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.dia, diaNumero === d && styles.diaActivo]}
              onPress={() => {
                setDia(String(d));
                if (error) setError("");
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: diaNumero === d }}
            >
              <Text style={[styles.diaTexto, diaNumero === d && styles.diaTextoActivo]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Campo
          placeholder="Otro día (1 a 31)"
          accessibilityLabel="Día del mes en que pagas"
          value={dia}
          onChangeText={(t) => {
            setDia(t.replace(/\D/g, "").slice(0, 2));
            if (error) setError("");
          }}
          keyboardType="number-pad"
          error={error}
        />
        {diaValido && diaNumero > 28 ? (
          <Text style={styles.nota}>En meses más cortos se registra el último día.</Text>
        ) : null}

        <Text style={styles.label}>Categoría</Text>
        <View style={styles.fila}>
          {categorias.map((c) => {
            const cfg = categoriaConfig[c];
            const activa = categoria === c;
            return (
              <TouchableOpacity
                key={c}
                style={[styles.cat, activa && { backgroundColor: cfg.color + "33", borderColor: cfg.color }]}
                onPress={() => setCategoria(c)}
                accessibilityRole="radio"
                accessibilityState={{ selected: activa }}
              >
                <Ionicons name={cfg.icon} size={16} color={activa ? cfg.color : colors.textMuted} />
                <Text style={[styles.catTexto, activa && { color: cfg.color }]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <SelectorOrigen valor={bolsilloId} onCambiar={setBolsilloId} bolsillos={bolsillos} />
        {bolsilloId ? (
          <Text style={styles.nota}>Si ese día el bolsillo no alcanza, sale del disponible.</Text>
        ) : null}

        <View style={styles.switchFila}>
          <Text style={styles.switchTexto}>Avisarme el día antes</Text>
          <Switch value={avisar} onValueChange={setAvisar} accessibilityLabel="Avisarme el día antes" />
        </View>
        {!fijo && yaLlego ? (
          <View style={styles.switchFila}>
            <Text style={styles.switchTexto}>
              Ya lo pagué este mes{"\n"}
              <Text style={styles.nota}>
                {yaPagado
                  ? "Empieza a registrarse el próximo mes"
                  : `Se registra ya, con fecha del ${diaNumero}`}
              </Text>
            </Text>
            <Switch value={yaPagado} onValueChange={setYaPagado} accessibilityLabel="Ya lo pagué este mes" />
          </View>
        ) : null}

        <Boton titulo={fijo ? "Guardar cambios" : "Crear gasto fijo"} onPress={guardar} />
        {fijo ? (
          <TouchableOpacity style={styles.eliminarBtn} onPress={confirmarEliminar} accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={styles.eliminarTexto}>Eliminar gasto fijo</Text>
          </TouchableOpacity>
        ) : null}
        <Boton titulo="Cancelar" variante="texto" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}

/** Texto corto de un fijo para la lista: "Cada mes el 5 · próximo 5 ene" */
export function detalleFijo(fijo, proxima) {
  const [a, m, d] = proxima.split("-").map(Number);
  const corto = new Date(a, m - 1, d).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
  return `Cada mes el ${fijo.dia} · próximo ${corto} · ${pesos(fijo.monto)}`;
}

const styles = StyleSheet.create({
  hojaAlta: { maxHeight: "92%" },
  ayuda: { ...tipo.pie, color: colors.textSecondary, marginBottom: espacio.md },
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.sm, marginTop: espacio.xs },
  nota: { ...tipo.pie, color: colors.textMuted, marginTop: -4, marginBottom: espacio.md },
  fila: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.md },
  dia: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: radio.pastilla,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: espacio.sm,
  },
  diaActivo: { backgroundColor: colors.primary },
  diaTexto: { color: colors.textSecondary, fontWeight: "600" },
  diaTextoActivo: { color: colors.onPrimary },
  cat: {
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
  catTexto: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  switchFila: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: espacio.md,
    minHeight: 48,
    marginBottom: espacio.sm,
  },
  switchTexto: { ...tipo.cuerpo, color: colors.text, flex: 1 },
  eliminarBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.sm,
    minHeight: 48,
  },
  eliminarTexto: { color: colors.danger, fontSize: 15, fontWeight: "600" },
});
