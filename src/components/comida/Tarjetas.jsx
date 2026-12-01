import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { PLANES_AYUNO } from "../../storage/comida";

export const COLOR_MACRO = {
  proteina: "#FF8A65",
  carbohidratos: "#FFD54F",
  grasa: "#4FC3F7",
};

function BarraMacro({ nombre, color, valor, meta }) {
  const pct = meta ? Math.min(1, valor / meta) : 0;
  return (
    <View style={styles.macro}>
      <Text style={styles.macroNombre}>{nombre}</Text>
      <View style={styles.macroFondo}>
        <View style={[styles.macroRelleno, { width: `${pct * 100}%`, backgroundColor: color }]} />
      </View>
      <Text style={styles.macroValor}>
        {valor}
        <Text style={styles.macroMeta}>/{meta ?? "–"} g</Text>
      </Text>
    </View>
  );
}

/** Calorías del día (consumidas, meta, restantes) y macros. */
export function ResumenCalorias({ totales, metas, onEditar }) {
  const meta = metas?.calorias ?? 0;
  const restante = meta - totales.calorias;
  const pct = meta ? Math.min(1, totales.calorias / meta) : 0;
  const pasado = meta && totales.calorias > meta;

  return (
    <View style={styles.card}>
      <View style={styles.kcalFila}>
        <View>
          <Text style={styles.kcalGrande}>{totales.calorias}</Text>
          <Text style={styles.sub}>kcal comidas</Text>
        </View>
        <TouchableOpacity
          onPress={onEditar}
          style={styles.restante}
          accessibilityRole="button"
          accessibilityLabel={`Meta ${meta} kilocalorías. Editar metas`}
        >
          <Text style={[styles.kcalRestante, pasado && { color: colors.warning }]}>
            {meta ? Math.abs(restante) : "–"}
          </Text>
          <Text style={styles.sub}>
            {pasado ? "sobre la meta" : "restantes"} · meta {meta || "–"}
          </Text>
        </TouchableOpacity>
      </View>
      <View
        style={styles.kcalBarra}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Calorías del día"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      >
        <View
          style={[
            styles.kcalRelleno,
            { width: `${pct * 100}%`, backgroundColor: pasado ? colors.warning : colors.success },
          ]}
        />
      </View>
      <BarraMacro nombre="Proteína" color={COLOR_MACRO.proteina} valor={totales.proteina} meta={metas?.proteina} />
      <BarraMacro nombre="Carbos" color={COLOR_MACRO.carbohidratos} valor={totales.carbohidratos} meta={metas?.carbohidratos} />
      <BarraMacro nombre="Grasa" color={COLOR_MACRO.grasa} valor={totales.grasa} meta={metas?.grasa} />
    </View>
  );
}

/** Vasos de agua: +250 / -250 ml. */
export function TarjetaAgua({ ml, meta = 2000, onSumar }) {
  const vasos = Math.round(meta / 250);
  const llenos = Math.floor(ml / 250);
  function tocar(n) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSumar(n);
  }
  return (
    <View style={styles.card}>
      <View style={styles.cabecera}>
        <Ionicons name="water" size={18} color={colors.info} />
        <Text style={styles.titulo}>Agua</Text>
        <Text style={styles.sub}>
          {(ml / 1000).toFixed(2).replace(/\.?0+$/, "")} / {meta / 1000} L
        </Text>
      </View>
      <View style={styles.vasos}>
        {Array.from({ length: Math.min(vasos, 16) }, (_, i) => (
          <Ionicons key={i} name={i < llenos ? "water" : "water-outline"} size={22} color={i < llenos ? colors.info : colors.textMuted} />
        ))}
      </View>
      <View style={styles.botones}>
        <BotonChico icono="remove" etiqueta="Quitar un vaso" onPress={() => tocar(-250)} />
        <BotonChico icono="add" etiqueta="Agregar un vaso de 250 ml" texto="Vaso" onPress={() => tocar(250)} />
        <BotonChico icono="add" etiqueta="Agregar una botella de 500 ml" texto="Botella" onPress={() => tocar(500)} />
      </View>
    </View>
  );
}

function BotonChico({ icono, texto, etiqueta, onPress, color = colors.text }) {
  return (
    <TouchableOpacity style={styles.botonChico} onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta}>
      <Ionicons name={icono} size={18} color={color} />
      {texto ? <Text style={[styles.botonChicoTexto, { color }]}>{texto}</Text> : null}
    </TouchableOpacity>
  );
}

function formatoDuracion(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Ayuno intermitente: elegir plan, cronómetro y terminar. */
export function TarjetaAyuno({ ayuno, horasPlan = 16, onEmpezar, onTerminar, onCancelar, onCambiarPlan }) {
  const actual = ayuno?.actual;
  const [ahora, setAhora] = useState(Date.now());

  useEffect(() => {
    if (!actual) return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [actual]);

  const ultimo = ayuno?.historial?.[0];

  if (!actual) {
    return (
      <View style={styles.card}>
        <View style={styles.cabecera}>
          <Ionicons name="timer-outline" size={18} color={colors.xp} />
          <Text style={styles.titulo}>Ayuno intermitente</Text>
        </View>
        <View style={styles.planes}>
          {PLANES_AYUNO.map((h) => (
            <TouchableOpacity
              key={h}
              onPress={() => onCambiarPlan(h)}
              style={[styles.plan, h === horasPlan && styles.planActivo]}
              accessibilityRole="button"
              accessibilityState={{ selected: h === horasPlan }}
              accessibilityLabel={`Plan ${h} a ${24 - h}`}
            >
              <Text style={[styles.planTexto, h === horasPlan && styles.planTextoActivo]}>
                {h}:{24 - h}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {ultimo ? (
          <Text style={styles.sub}>
            Último: {ultimo.horas} h de {ultimo.meta} h {ultimo.cumplido ? "✅" : ""}
          </Text>
        ) : null}
        <TouchableOpacity style={styles.botonAncho} onPress={() => onEmpezar(horasPlan)} accessibilityRole="button">
          <Text style={styles.botonAnchoTexto}>Empezar ayuno de {horasPlan} h</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const inicio = new Date(actual.inicio).getTime();
  const metaMs = actual.horas * 3600000;
  const pasado = ahora - inicio;
  const pct = Math.min(1, pasado / metaMs);
  const listo = pasado >= metaMs;
  const fin = new Date(inicio + metaMs);

  return (
    <View style={styles.card}>
      <View style={styles.cabecera}>
        <Ionicons name="timer" size={18} color={colors.xp} />
        <Text style={styles.titulo}>Ayunando · {actual.horas}:{24 - actual.horas}</Text>
      </View>
      <Text style={styles.cronometro} accessibilityLabel={`Llevas ${formatoDuracion(pasado)}`}>
        {formatoDuracion(pasado)}
      </Text>
      <Text style={styles.sub}>
        {listo
          ? "¡Meta cumplida! Termina cuando quieras."
          : `Faltan ${formatoDuracion(metaMs - pasado)} · termina a las ${fin.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}`}
      </Text>
      <View style={[styles.kcalBarra, { marginTop: 10 }]}>
        <View style={[styles.kcalRelleno, { width: `${pct * 100}%`, backgroundColor: colors.xp }]} />
      </View>
      <View style={styles.botones}>
        <TouchableOpacity style={[styles.botonAncho, { flex: 1 }]} onPress={onTerminar} accessibilityRole="button">
          <Text style={styles.botonAnchoTexto}>{listo ? "Terminar y cobrar XP" : "Terminar ahora"}</Text>
        </TouchableOpacity>
        <BotonChico icono="close" etiqueta="Cancelar ayuno" onPress={onCancelar} color={colors.textSecondary} />
      </View>
    </View>
  );
}

/** Peso: último registro, cambio y mini gráfico de los últimos registros. */
export function TarjetaPeso({ pesos, onAnotar }) {
  const ultimos = (pesos ?? []).slice(-14);
  const ultimo = ultimos[ultimos.length - 1];
  const primero = ultimos[0];
  const cambio = ultimo && primero ? Math.round((ultimo.kg - primero.kg) * 10) / 10 : 0;
  const min = Math.min(...ultimos.map((p) => p.kg));
  const max = Math.max(...ultimos.map((p) => p.kg));

  return (
    <View style={styles.card}>
      <View style={styles.cabecera}>
        <Ionicons name="scale-outline" size={18} color={colors.text} />
        <Text style={styles.titulo}>Peso</Text>
        <TouchableOpacity onPress={onAnotar} style={styles.enlace} accessibilityRole="button">
          <Text style={styles.enlaceTexto}>Anotar</Text>
        </TouchableOpacity>
      </View>
      {ultimo ? (
        <>
          <Text style={styles.kcalGrande}>
            {ultimo.kg} <Text style={styles.sub}>kg</Text>
          </Text>
          {ultimos.length > 1 ? (
            <Text style={styles.sub}>
              {cambio === 0 ? "Sin cambios" : `${cambio > 0 ? "+" : ""}${cambio} kg`} desde el {primero.fecha.slice(5).split("-").reverse().join("/")}
            </Text>
          ) : null}
          {ultimos.length > 1 ? (
            <View style={styles.grafico} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {ultimos.map((p) => (
                <View
                  key={p.fecha}
                  style={[styles.columna, { height: 12 + (max > min ? ((p.kg - min) / (max - min)) * 40 : 20) }]}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <Text style={styles.sub}>Anota tu peso de vez en cuando para ver tu progreso.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 12, gap: 8 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 8 },
  titulo: { color: colors.text, fontSize: 15, fontWeight: "700", flex: 1 },
  sub: { color: colors.textSecondary, fontSize: 12 },
  kcalFila: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  kcalGrande: { color: colors.text, fontSize: 32, fontWeight: "800" },
  restante: { alignItems: "flex-end", minHeight: 48, justifyContent: "flex-end" },
  kcalRestante: { color: colors.success, fontSize: 22, fontWeight: "800" },
  kcalBarra: { height: 10, backgroundColor: colors.input, borderRadius: 5, overflow: "hidden", marginBottom: 6 },
  kcalRelleno: { height: "100%", borderRadius: 5 },
  macro: { flexDirection: "row", alignItems: "center", gap: 10 },
  macroNombre: { color: colors.textSecondary, fontSize: 12, width: 62 },
  macroFondo: { flex: 1, height: 6, backgroundColor: colors.input, borderRadius: 3, overflow: "hidden" },
  macroRelleno: { height: "100%", borderRadius: 3 },
  macroValor: { color: colors.text, fontSize: 12, fontWeight: "600", minWidth: 64, textAlign: "right" },
  macroMeta: { color: colors.textMuted, fontWeight: "400" },
  vasos: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  botones: { flexDirection: "row", gap: 8, marginTop: 4 },
  botonChico: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.input,
    borderRadius: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: "center",
  },
  botonChicoTexto: { fontSize: 13, fontWeight: "600" },
  planes: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  plan: { backgroundColor: colors.input, borderRadius: 10, paddingHorizontal: 12, minHeight: 40, justifyContent: "center" },
  planActivo: { backgroundColor: colors.xp },
  planTexto: { color: colors.text, fontWeight: "600" },
  planTextoActivo: { color: colors.onPrimary },
  botonAncho: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  botonAnchoTexto: { color: colors.onPrimary, fontWeight: "700" },
  cronometro: { color: colors.text, fontSize: 36, fontWeight: "800", fontVariant: ["tabular-nums"] },
  enlace: { minHeight: 36, justifyContent: "center", paddingHorizontal: 6 },
  enlaceTexto: { color: colors.info, fontWeight: "600" },
  grafico: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 54, marginTop: 4 },
  columna: { flex: 1, backgroundColor: colors.info + "88", borderRadius: 3 },
});
