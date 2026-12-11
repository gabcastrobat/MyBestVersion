import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { flujo, pesos, saldoBolsillo, saldos, ultimosMovimientos } from "../../billetera/calculo";
import { proximaFecha, totalMensual } from "../../billetera/fijos";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";
import { useBilletera } from "../../hooks/useBilletera";
import { useGastos } from "../../hooks/useGastos";
import AsyncStorage from "../../sync/almacen";
import { fechaLocal, hoy } from "../../utils/fechas";
import { montoParaEditar, parseMonto } from "../../utils/montos";
import { periodo } from "../../utils/periodos";
import { BottomSheet } from "../BottomSheet";
import { Boton } from "../Boton";
import { Campo } from "../Campo";
import { EstadoError } from "../EstadoError";
import { detalleFijo, HojaFijo } from "./HojaFijo";
import { BarraMeta, HojaBolsillo, HojaEditarBolsillo } from "./HojasBolsillo";
import { categoriaConfig } from "./TabGastos";

// Ocultar los saldos (el ojito): se queda en este teléfono, no viaja
const KEY_OCULTO = "billetera_oculto";
const diaDe = (iso) => fechaLocal(new Date(iso));

/**
 * "Mi plata": disponible, total con bolsillos, accesos rápidos, bolsillos,
 * cómo va el mes y lo último que pasó.
 *
 * @param {Function} onNuevo  (tab: "Gastos" | "Ingresos") → abre esa pestaña con la hoja de nuevo
 */
export function TabPlata({ onNuevo }) {
  const {
    billetera,
    error,
    reintentar,
    crearBolsillo,
    editarBolsillo,
    eliminarBolsillo,
    mover,
    ajustar,
    crearFijo,
    editarFijo,
    eliminarFijo,
  } = useBilletera();
  const { gastos, reintentar: reintentarGastos } = useGastos();
  const [oculto, setOculto] = useState(false);
  // Hoja abierta: null | { tipo: "bolsillo", id } | { tipo: "editar", id|null }
  //              | { tipo: "fijo", id|null } | { tipo: "ajustar" }
  const [hoja, setHoja] = useState(null);
  const [textoAjuste, setTextoAjuste] = useState("");
  const [errorAjuste, setErrorAjuste] = useState("");

  useEffect(() => {
    AsyncStorage.getItem(KEY_OCULTO).then((v) => setOculto(v === "1")).catch(() => {});
  }, []);

  function alternarOculto() {
    const nuevo = !oculto;
    setOculto(nuevo);
    AsyncStorage.setItem(KEY_OCULTO, nuevo ? "1" : "0").catch(() => {});
  }

  const ver = (n) => (oculto ? "$ ••••••" : pesos(n));
  const { disponible, enBolsillos, total } = saldos(billetera, gastos);
  const mes = periodo("Mes", 0);
  const delMes = flujo(billetera.ingresos, gastos, mes.desde, mes.hasta, diaDe);
  const ultimos = ultimosMovimientos(billetera, gastos, 8);
  const sinNada = !billetera.ingresos.length && !billetera.bolsillos.length && billetera.base === 0;

  const bolsilloAbierto =
    hoja?.tipo === "bolsillo" ? billetera.bolsillos.find((b) => b.id === hoja.id) : null;
  const bolsilloEditando =
    hoja?.tipo === "editar" && hoja.id ? billetera.bolsillos.find((b) => b.id === hoja.id) : null;
  const fijoEditando =
    hoja?.tipo === "fijo" && hoja.id ? billetera.fijos.find((f) => f.id === hoja.id) : null;
  const bolsillosConSaldo = billetera.bolsillos.map((b) => ({
    ...b,
    saldo: saldoBolsillo(b.id, billetera.movimientos, gastos),
  }));
  const fijos = [...billetera.fijos].sort((a, b) => a.dia - b.dia);

  async function guardarFijo(datos) {
    if (fijoEditando) await editarFijo(fijoEditando.id, datos);
    else await crearFijo(datos);
    setHoja(null);
    // Si se registró un gasto al crearlo, que el disponible lo muestre ya
    reintentarGastos();
  }

  function abrirAjuste() {
    setTextoAjuste(disponible > 0 ? montoParaEditar(disponible) : "");
    setErrorAjuste("");
    setHoja({ tipo: "ajustar" });
  }

  async function guardarAjuste() {
    const valor = parseMonto(textoAjuste);
    if (!Number.isFinite(valor) || valor < 0)
      return setErrorAjuste("Escribe cuánto tienes (ej: 350.000)");
    try {
      await ajustar(valor);
      setHoja(null);
    } catch (e) {
      setErrorAjuste(e.message);
    }
  }

  async function guardarBolsillo(datos) {
    if (bolsilloEditando) {
      await editarBolsillo(bolsilloEditando.id, datos);
      setHoja({ tipo: "bolsillo", id: bolsilloEditando.id });
    } else {
      const nueva = await crearBolsillo(datos);
      const creado = nueva.bolsillos[nueva.bolsillos.length - 1];
      setHoja(creado ? { tipo: "bolsillo", id: creado.id } : null);
    }
  }

  if (error && sinNada) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <EstadoError
          mensaje="No se pudo cargar tu plata. Sigue guardada en el teléfono."
          onReintentar={reintentar}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.contenido}>
        {/* Saldo */}
        <View style={styles.saldoCard}>
          <View style={styles.filaEntre}>
            <Text style={styles.saldoLabel}>Disponible</Text>
            <TouchableOpacity
              onPress={alternarOculto}
              style={styles.ojo}
              accessibilityRole="button"
              accessibilityLabel={oculto ? "Mostrar saldos" : "Ocultar saldos"}
            >
              <Ionicons name={oculto ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.saldoMonto, disponible < 0 && !oculto && { color: colors.danger }]}>
            {ver(disponible)}
          </Text>
          <View style={styles.filaEntre}>
            <Text style={styles.saldoSub}>Total con bolsillos: {ver(total)}</Text>
            <TouchableOpacity onPress={abrirAjuste} accessibilityRole="button" style={styles.ajustarBtn}>
              <Text style={styles.ajustarTexto}>Ajustar saldo</Text>
            </TouchableOpacity>
          </View>
          {sinNada ? (
            <Text style={styles.pista}>
              Empieza diciendo cuánto tienes hoy con “Ajustar saldo”, o registra un ingreso.
            </Text>
          ) : null}
        </View>

        {/* Accesos rápidos */}
        <View style={styles.acciones}>
          {[
            { texto: "Ingreso", icono: "arrow-down", color: colors.success, onPress: () => onNuevo("Ingresos") },
            { texto: "Gasto", icono: "arrow-up", color: colors.danger, onPress: () => onNuevo("Gastos") },
            {
              texto: "Bolsillo",
              icono: "add",
              color: colors.accent,
              onPress: () => setHoja({ tipo: "editar", id: null }),
            },
          ].map((a) => (
            <TouchableOpacity
              key={a.texto}
              style={styles.accion}
              onPress={a.onPress}
              accessibilityRole="button"
              accessibilityLabel={`Nuevo ${a.texto.toLowerCase()}`}
            >
              <View style={[styles.accionIcono, { backgroundColor: a.color + "22" }]}>
                <Ionicons name={a.icono} size={22} color={a.color} />
              </View>
              <Text style={styles.accionTexto}>{a.texto}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Bolsillos */}
        <View style={styles.filaEntre}>
          <Text style={styles.seccion}>Bolsillos</Text>
          <Text style={styles.seccionValor}>{ver(enBolsillos)}</Text>
        </View>
        <View style={styles.bolsillos}>
          {billetera.bolsillos.map((b) => {
            const saldo = saldoBolsillo(b.id, billetera.movimientos, gastos);
            return (
              <TouchableOpacity
                key={b.id}
                style={styles.bolsillo}
                onPress={() => setHoja({ tipo: "bolsillo", id: b.id })}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Bolsillo ${b.nombre}, ${oculto ? "saldo oculto" : pesos(saldo)}`}
              >
                <View style={[styles.bolsilloIcono, { backgroundColor: b.color + "22" }]}>
                  <Ionicons name={b.icono} size={20} color={b.color} />
                </View>
                <Text style={styles.bolsilloNombre} numberOfLines={1}>
                  {b.nombre}
                </Text>
                <Text style={styles.bolsilloSaldo}>{ver(saldo)}</Text>
                {b.meta ? (
                  <View style={{ marginTop: espacio.sm }}>
                    <BarraMeta saldo={saldo} meta={b.meta} color={b.color} />
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={[styles.bolsillo, styles.bolsilloNuevo]}
            onPress={() => setHoja({ tipo: "editar", id: null })}
            accessibilityRole="button"
            accessibilityLabel="Crear bolsillo"
          >
            <Ionicons name="add-circle-outline" size={26} color={colors.textSecondary} />
            <Text style={styles.bolsilloNuevoTexto}>
              {billetera.bolsillos.length ? "Nuevo bolsillo" : "Crea un bolsillo para separar plata"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Gastos fijos */}
        <View style={styles.filaEntre}>
          <Text style={styles.seccion}>Gastos fijos</Text>
          {fijos.length ? (
            <Text style={styles.seccionValor}>{ver(totalMensual(fijos))} al mes</Text>
          ) : null}
        </View>
        <View style={styles.fijos}>
          {fijos.map((f) => {
            const cfg = categoriaConfig[f.categoria] || categoriaConfig.Otro;
            const desde = billetera.bolsillos.find((b) => b.id === f.bolsilloId);
            return (
              <TouchableOpacity
                key={f.id}
                style={styles.mov}
                onPress={() => setHoja({ tipo: "fijo", id: f.id })}
                accessibilityRole="button"
                accessibilityLabel={`Gasto fijo ${f.descripcion}. Editar`}
              >
                <View style={[styles.movIcono, { backgroundColor: cfg.color + "22" }]}>
                  <Ionicons name={cfg.icon} size={18} color={cfg.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.movTexto} numberOfLines={1}>
                    {f.descripcion}
                    {desde ? <Text style={styles.movDetalle}>{`  de ${desde.nombre}`}</Text> : null}
                  </Text>
                  <Text style={styles.movDetalle} numberOfLines={1}>
                    {oculto
                      ? `Cada mes el ${f.dia}`
                      : detalleFijo(f, proximaFecha(f, hoy()))}
                  </Text>
                </View>
                {f.avisar ? (
                  <Ionicons name="notifications-outline" size={16} color={colors.textMuted} />
                ) : null}
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={[styles.mov, styles.fijoNuevo]}
            onPress={() => setHoja({ tipo: "fijo", id: null })}
            accessibilityRole="button"
          >
            <Ionicons name="repeat" size={20} color={colors.textSecondary} />
            <Text style={styles.bolsilloNuevoTexto}>
              {fijos.length
                ? "Nuevo gasto fijo"
                : "Arriendo, Netflix, plan del celular… se registran solos cada mes"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* El mes */}
        <Text style={styles.seccion}>{mes.texto}</Text>
        <View style={styles.mesCard}>
          <View style={styles.mesCol}>
            <Text style={styles.mesLabel}>Entró</Text>
            <Text style={[styles.mesValor, { color: colors.success }]}>{ver(delMes.entra)}</Text>
          </View>
          <View style={styles.mesCol}>
            <Text style={styles.mesLabel}>Salió</Text>
            <Text style={[styles.mesValor, { color: colors.danger }]}>{ver(delMes.sale)}</Text>
          </View>
          <View style={styles.mesCol}>
            <Text style={styles.mesLabel}>Te quedó</Text>
            <Text style={styles.mesValor}>{ver(delMes.neto)}</Text>
          </View>
        </View>

        {/* Últimos movimientos */}
        <Text style={styles.seccion}>Últimos movimientos</Text>
        {ultimos.length === 0 ? (
          <Text style={styles.vacio}>Aquí verás lo que entra, lo que sale y lo que guardas.</Text>
        ) : (
          ultimos.map((m) => {
            const esBolsillo = m.tipo === "guardar" || m.tipo === "sacar";
            const icono =
              m.tipo === "ingreso"
                ? "arrow-down"
                : m.tipo === "gasto"
                  ? "arrow-up"
                  : (m.bolsillo?.icono ?? "wallet-outline");
            const color =
              m.tipo === "ingreso"
                ? colors.success
                : m.tipo === "gasto"
                  ? colors.danger
                  : (m.bolsillo?.color ?? colors.accent);
            const signo = m.tipo === "ingreso" ? "+" : m.tipo === "gasto" ? "−" : "";
            const Fila = esBolsillo ? TouchableOpacity : View;
            return (
              <Fila
                key={m.clave}
                style={styles.mov}
                {...(esBolsillo
                  ? {
                      onPress: () => setHoja({ tipo: "bolsillo", id: m.bolsillo.id }),
                      accessibilityRole: "button",
                    }
                  : {})}
              >
                <View style={[styles.movIcono, { backgroundColor: color + "22" }]}>
                  <Ionicons name={icono} size={18} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.movTexto} numberOfLines={1}>
                    {m.texto}
                  </Text>
                  <Text style={styles.movDetalle}>
                    {m.detalle} ·{" "}
                    {new Date(m.fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" })}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.movMonto,
                    m.tipo === "ingreso" && { color: colors.success },
                    esBolsillo && { color: colors.textSecondary },
                  ]}
                >
                  {signo}
                  {ver(Math.abs(m.monto))}
                </Text>
              </Fila>
            );
          })
        )}
      </ScrollView>

      <HojaBolsillo
        bolsillo={bolsilloAbierto}
        saldo={bolsilloAbierto ? saldoBolsillo(bolsilloAbierto.id, billetera.movimientos, gastos) : 0}
        disponible={disponible}
        movimientos={billetera.movimientos}
        gastos={gastos}
        oculto={oculto}
        onMover={mover}
        onEditar={(id) => setHoja({ tipo: "editar", id })}
        onEliminar={async (id) => {
          await eliminarBolsillo(id);
          setHoja(null);
        }}
        onClose={() => setHoja(null)}
      />

      <HojaEditarBolsillo
        visible={hoja?.tipo === "editar"}
        bolsillo={bolsilloEditando}
        onGuardar={guardarBolsillo}
        onClose={() => setHoja(bolsilloEditando ? { tipo: "bolsillo", id: bolsilloEditando.id } : null)}
      />

      <HojaFijo
        visible={hoja?.tipo === "fijo"}
        fijo={fijoEditando}
        bolsillos={bolsillosConSaldo}
        onGuardar={guardarFijo}
        onEliminar={async (id) => {
          await eliminarFijo(id);
          setHoja(null);
        }}
        onClose={() => setHoja(null)}
      />

      <BottomSheet
        visible={hoja?.tipo === "ajustar"}
        onClose={() => setHoja(null)}
        titulo="Ajustar saldo"
      >
        <Text style={styles.ayuda}>
          ¿Cuánta plata tienes disponible hoy, sin contar lo de los bolsillos? Desde ahí sumamos
          tus ingresos y restamos tus gastos.
        </Text>
        <Campo
          placeholder="Ej: 350.000"
          accessibilityLabel="Saldo disponible hoy en pesos"
          value={textoAjuste}
          onChangeText={(t) => {
            setTextoAjuste(t);
            if (errorAjuste) setErrorAjuste("");
          }}
          keyboardType="decimal-pad"
          error={errorAjuste}
        />
        <Boton titulo="Guardar" onPress={guardarAjuste} />
        <Boton titulo="Cancelar" variante="texto" onPress={() => setHoja(null)} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centrado: { justifyContent: "center" },
  contenido: { padding: espacio.lg, paddingTop: espacio.sm, paddingBottom: 40 },
  filaEntre: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },

  saldoCard: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta + 4,
    padding: 20,
    marginBottom: espacio.lg,
    borderWidth: 1,
    borderColor: colors.accent + "33",
  },
  saldoLabel: { ...tipo.cuerpo, color: colors.textSecondary },
  ojo: { padding: espacio.xs },
  saldoMonto: { fontSize: 36, fontWeight: "800", color: colors.text, marginVertical: espacio.xs },
  saldoSub: { ...tipo.pie, color: colors.textSecondary, flex: 1 },
  ajustarBtn: { minHeight: 32, justifyContent: "center", paddingLeft: espacio.sm },
  ajustarTexto: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  pista: { ...tipo.pie, color: colors.textMuted, marginTop: espacio.md },

  acciones: { flexDirection: "row", justifyContent: "space-around", marginBottom: espacio.xl },
  accion: { alignItems: "center", gap: 6, minWidth: 72 },
  accionIcono: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  accionTexto: { ...tipo.pie, color: colors.text, fontWeight: "600" },

  seccion: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginBottom: espacio.sm,
    marginTop: espacio.xs,
  },
  seccionValor: { ...tipo.pie, color: colors.textSecondary, marginBottom: espacio.sm },

  bolsillos: { flexDirection: "row", flexWrap: "wrap", gap: espacio.md, marginBottom: espacio.xl },
  bolsillo: {
    width: "47.5%",
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    minHeight: 112,
  },
  bolsilloIcono: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: espacio.sm,
  },
  bolsilloNombre: { ...tipo.cuerpo, color: colors.textSecondary },
  bolsilloSaldo: { ...tipo.subtitulo, color: colors.text, marginTop: 2 },
  bolsilloNuevo: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio.sm,
  },
  bolsilloNuevoTexto: { ...tipo.pie, color: colors.textSecondary, textAlign: "center" },

  fijos: { marginBottom: espacio.xl },
  fijoNuevo: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.input,
    justifyContent: "center",
  },
  mesCard: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.xl,
  },
  mesCol: { flex: 1, alignItems: "center" },
  mesLabel: { ...tipo.pie, color: colors.textSecondary, marginBottom: 4 },
  mesValor: { ...tipo.subtitulo, color: colors.text },

  vacio: { ...tipo.cuerpo, color: colors.textMuted, textAlign: "center", paddingVertical: espacio.lg },
  mov: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    marginBottom: espacio.sm,
    minHeight: 56,
  },
  movIcono: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  movTexto: { ...tipo.cuerpo, color: colors.text, fontWeight: "500" },
  movDetalle: { ...tipo.pie, color: colors.textSecondary, marginTop: 2 },
  movMonto: { ...tipo.subtitulo, color: colors.text },

  ayuda: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.md },
});
