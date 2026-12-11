import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { distribuir, MINUTOS_MIN_VISIBLE, minutosAHora } from "../../calendario/eventos";
import { ALTO_HORA, CALENDARIOS } from "../../calendario/estilo";
import { colors } from "../../constants/colors";

const ANCHO_HORAS = 48;
const ROJO_AHORA = "#FF5A5F";
const MAX_TODO_EL_DIA = 3;

const aDate = (fecha) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
};

const minutosAhora = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

// "1 AM", "12 PM"... (la de las 12 AM no se escribe, como en Google)
const etiquetaHora = (h) => (h === 0 ? "" : `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`);

/**
 * Grilla por horas estilo Google Calendar, para 1 día (vista Día) o 7
 * (vista Semana).
 *
 * @param {string[]} dias           fechas "YYYY-MM-DD" (columnas)
 * @param {Object}   eventosPorDia  { fecha: evento[] } (ver calendario/eventos.js)
 * @param {string}   hoyStr
 * @param {Function} onHueco        (fecha, minutos) → tocar un espacio vacío
 * @param {Function} onEvento       (evento) → tocar un bloque
 * @param {Function} onDia          (fecha) → tocar la cabecera de un día
 * @param {Function} onDeslizar     (+1 | -1) → deslizar a la izquierda/derecha
 */
export function GrillaHoras({ dias, eventosPorDia, hoyStr, onHueco, onEvento, onDia, onDeslizar }) {
  const scroll = useRef(null);
  const [ahora, setAhora] = useState(minutosAhora);
  const semana = dias.length > 1;

  // La línea roja de "ahora" avanza cada minuto
  useEffect(() => {
    const id = setInterval(() => setAhora(minutosAhora()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Al abrir, la grilla arranca un poco antes de la hora actual (como Google)
  useEffect(() => {
    const y = Math.max(0, (minutosAhora() / 60 - 1.5) * ALTO_HORA);
    const t = setTimeout(() => scroll.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(t);
  }, []);

  // Deslizar a los lados cambia de día/semana. Solo se activa con un gesto
  // claramente horizontal: el desplazamiento vertical sigue siendo del scroll.
  const deslizar = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-30, 30])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      if (e.translationX < -60) onDeslizar?.(1);
      else if (e.translationX > 60) onDeslizar?.(-1);
    });

  const todoElDia = dias.map((f) => (eventosPorDia[f] ?? []).filter((e) => e.inicio === null));
  const hayTodoElDia = todoElDia.some((l) => l.length > 0);

  return (
    <GestureDetector gesture={deslizar}>
      <View style={styles.contenedor}>
        {/* Cabecera: día de la semana + número (hoy en círculo) */}
        <View style={styles.cabecera}>
          <View style={{ width: ANCHO_HORAS }} />
          {dias.map((f) => {
            const d = aDate(f);
            const esHoy = f === hoyStr;
            return (
              <TouchableOpacity
                key={f}
                style={styles.cabeceraDia}
                onPress={() => onDia?.(f)}
                disabled={!onDia}
                accessibilityRole="button"
                accessibilityLabel={d.toLocaleDateString("es-CO", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              >
                <Text style={[styles.cabeceraSemana, esHoy && { color: ROJO_AHORA }]}>
                  {d.toLocaleDateString("es-CO", { weekday: "short" }).replace(".", "")}
                </Text>
                <View style={[styles.circuloDia, esHoy && styles.circuloHoy, !semana && styles.circuloGrande]}>
                  <Text
                    style={[
                      styles.numeroDia,
                      !semana && styles.numeroGrande,
                      esHoy && { color: colors.text },
                    ]}
                  >
                    {d.getDate()}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Fila "todo el día": tareas con fecha pero sin hora */}
        {hayTodoElDia && (
          <View style={styles.filaTodoElDia}>
            <View style={{ width: ANCHO_HORAS }} />
            {todoElDia.map((lista, i) => (
              <View key={dias[i]} style={styles.columnaTodoElDia}>
                {lista.slice(0, MAX_TODO_EL_DIA).map((ev) => (
                  <Bloque key={ev.id} ev={ev} compacto onPress={() => onEvento(ev)} />
                ))}
                {lista.length > MAX_TODO_EL_DIA && (
                  <Text style={styles.mas}>+{lista.length - MAX_TODO_EL_DIA}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        <ScrollView ref={scroll} style={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={[styles.cuerpo, { height: 24 * ALTO_HORA }]}>
            {/* Líneas de las horas (debajo de todo) */}
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              {Array.from({ length: 24 }, (_, h) => (
                <View key={h} style={[styles.lineaHora, { top: h * ALTO_HORA }]}>
                  <Text style={styles.textoHora}>{etiquetaHora(h)}</Text>
                  <View style={styles.raya} />
                </View>
              ))}
            </View>

            <View style={{ width: ANCHO_HORAS }} />
            {dias.map((f) => {
              const bloques = distribuir(eventosPorDia[f] ?? []);
              return (
                <Pressable
                  key={f}
                  style={styles.columna}
                  // Tocar un hueco: crea una tarea a esa hora (redondeada a la media hora)
                  onPress={(e) => {
                    // En el teléfono llega locationY; en web (clic de mouse), offsetY
                    const y = e.nativeEvent.locationY ?? e.nativeEvent.offsetY;
                    if (!Number.isFinite(y)) return onHueco?.(f, null);
                    const min = Math.floor((y / ALTO_HORA) * 2) * 30;
                    onHueco?.(f, Math.min(Math.max(min, 0), 23 * 60 + 30));
                  }}
                  accessibilityLabel={`Crear tarea el ${f}`}
                >
                  {bloques.map((ev) => (
                    <Bloque
                      key={ev.id}
                      ev={ev}
                      angosto={semana || ev.cols > 2}
                      style={{
                        position: "absolute",
                        top: (ev.inicio / 60) * ALTO_HORA + 1,
                        height:
                          (Math.max(ev.fin - ev.inicio, MINUTOS_MIN_VISIBLE) / 60) * ALTO_HORA - 2,
                        left: `${(ev.col / ev.cols) * 100}%`,
                        width: `${100 / ev.cols}%`,
                      }}
                      onPress={() => onEvento(ev)}
                    />
                  ))}

                  {/* Ahora */}
                  {f === hoyStr && (
                    <View
                      pointerEvents="none"
                      style={[styles.ahora, { top: (ahora / 60) * ALTO_HORA }]}
                    >
                      <View style={styles.puntoAhora} />
                      <View style={styles.lineaAhora} />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </GestureDetector>
  );
}

// Un evento: bloque de color con título y hora
function Bloque({ ev, style, onPress, compacto = false, angosto = false }) {
  const color = ev.color ?? CALENDARIOS[ev.tipo]?.color ?? colors.accent;
  const rango =
    ev.inicio === null
      ? "Todo el día"
      : `${minutosAHora(ev.inicio)} – ${minutosAHora(ev.fin)}`;
  return (
    <TouchableOpacity
      style={[
        styles.bloque,
        { backgroundColor: color },
        compacto && styles.bloqueCompacto,
        ev.vencida && styles.bloqueVencido,
        ev.hecho && styles.bloqueHecho,
        style,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${ev.calNombre ?? CALENDARIOS[ev.tipo]?.label ?? ""}: ${ev.titulo}, ${rango}${
        ev.hecho ? ", hecho" : ev.vencida ? ", vencida" : ""
      }`}
    >
      <Text
        style={[styles.bloqueTitulo, angosto && styles.bloqueTituloAngosto, ev.hecho && styles.tachado]}
        numberOfLines={compacto ? 1 : 3}
      >
        {ev.hecho ? "✓ " : ""}
        {ev.titulo}
      </Text>
      {!compacto && !angosto && ev.fin - ev.inicio >= 45 && (
        <Text style={styles.bloqueHora} numberOfLines={1}>
          {rango}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1 },
  cabecera: {
    flexDirection: "row",
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  cabeceraDia: { flex: 1, alignItems: "center", gap: 2, minHeight: 44 },
  cabeceraSemana: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  circuloDia: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  circuloGrande: { width: 40, height: 40, borderRadius: 20 },
  circuloHoy: { backgroundColor: ROJO_AHORA },
  numeroDia: { color: colors.text, fontSize: 15, fontWeight: "600" },
  numeroGrande: { fontSize: 22 },

  filaTodoElDia: {
    flexDirection: "row",
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  columnaTodoElDia: { flex: 1, gap: 2, paddingHorizontal: 1 },
  mas: { color: colors.textSecondary, fontSize: 11, textAlign: "center" },

  scroll: { flex: 1 },
  cuerpo: { flexDirection: "row" },
  lineaHora: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    height: 14,
    marginTop: -7,
  },
  textoHora: {
    width: ANCHO_HORAS - 6,
    textAlign: "right",
    paddingRight: 6,
    color: colors.textMuted,
    fontSize: 10,
  },
  raya: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  columna: {
    flex: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },

  bloque: {
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 2,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.background,
  },
  bloqueCompacto: { paddingVertical: 1 },
  bloqueVencido: { borderColor: colors.warning, borderWidth: 1.5 },
  bloqueHecho: { opacity: 0.45 },
  bloqueTitulo: { color: colors.onAccent, fontSize: 12, fontWeight: "600" },
  bloqueTituloAngosto: { fontSize: 10 },
  bloqueHora: { color: colors.onAccent, fontSize: 11, opacity: 0.8 },
  tachado: { textDecorationLine: "line-through" },

  ahora: {
    position: "absolute",
    left: -5,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    height: 10,
    marginTop: -5,
  },
  puntoAhora: { width: 10, height: 10, borderRadius: 5, backgroundColor: ROJO_AHORA },
  lineaAhora: { flex: 1, height: 2, backgroundColor: ROJO_AHORA },
});
