import { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../constants/colors";
import { espacio, radio, tipo } from "../constants/tema";
import { fechaLocal, hoy } from "../utils/fechas";

const CELDA = 12;
const HUECO = 3;
const PASO = CELDA + HUECO;
const DIAS_FILA = ["L", "", "M", "", "V", "", ""];

// Intensidad 0–4 según cuántas cosas hiciste ese día
function nivel(total) {
  if (!total) return 0;
  if (total <= 2) return 1;
  if (total <= 4) return 2;
  if (total <= 7) return 3;
  return 4;
}
const COLORES = [colors.input, colors.accent + "45", colors.accent + "80", colors.accent + "BB", colors.accent];

/** Suma de lo hecho en un día del resumen del calendario. */
export function totalDelDia(conteo) {
  if (!conteo) return 0;
  return Object.values(conteo).reduce((s, n) => s + (Number(n) || 0), 0);
}

/**
 * Semanas del año (columnas, de lunes a domingo). Los días fuera del año
 * quedan en null para que la cuadrícula empiece y termine alineada.
 */
function semanasDelAnio(anio) {
  const inicio = new Date(anio, 0, 1);
  const desfase = (inicio.getDay() + 6) % 7; // lunes = 0
  const cursor = new Date(anio, 0, 1 - desfase);
  const semanas = [];
  // El cursor arranca en el lunes de la primera semana (puede ser de
  // diciembre del año anterior) y avanza de a una semana hasta pasar el año
  while (cursor.getFullYear() <= anio) {
    const semana = [];
    for (let d = 0; d < 7; d++) {
      semana.push(cursor.getFullYear() === anio ? fechaLocal(cursor) : null);
      cursor.setDate(cursor.getDate() + 1);
    }
    semanas.push(semana);
  }
  return semanas;
}

// Racha más larga de días seguidos con algo hecho
function rachaMasLarga(fechas) {
  let mejor = 0;
  let actual = 0;
  let anterior = null;
  for (const f of fechas) {
    if (anterior) {
      const [a, m, d] = anterior.split("-").map(Number);
      const siguiente = fechaLocal(new Date(a, m - 1, d + 1));
      actual = siguiente === f ? actual + 1 : 1;
    } else actual = 1;
    mejor = Math.max(mejor, actual);
    anterior = f;
  }
  return mejor;
}

/**
 * Un año en cuadritos: cada día pinta más fuerte cuanto más hiciste.
 *
 * @param {Object}   resumen  { "YYYY-MM-DD": { habito: 2, tarea: 1, ... } }
 * @param {number}   anio
 * @param {string}   seleccionada  "YYYY-MM-DD"
 * @param {Function} onElegir      (fecha) => void
 */
export function MapaCalor({ resumen, anio, seleccionada, onElegir }) {
  const scroll = useRef(null);
  const semanas = semanasDelAnio(anio);
  const hoyStr = hoy();

  const activos = Object.keys(resumen)
    .filter((f) => f.startsWith(`${anio}-`) && totalDelDia(resumen[f]) > 0)
    .sort();
  const racha = rachaMasLarga(activos);

  // Etiqueta del mes en la semana donde empieza
  const etiquetas = semanas.map((s) => {
    const primero = s.find((f) => f && f.endsWith("-01"));
    if (!primero) return null;
    const [a, m] = primero.split("-").map(Number);
    return new Date(a, m - 1, 1).toLocaleDateString("es-CO", { month: "short" }).replace(".", "");
  });

  // En el año actual se abre mostrando las semanas recientes
  useEffect(() => {
    const t = setTimeout(() => {
      if (anio === Number(hoyStr.slice(0, 4))) scroll.current?.scrollToEnd({ animated: false });
      else scroll.current?.scrollTo({ x: 0, animated: false });
    }, 0);
    return () => clearTimeout(t);
  }, [anio, hoyStr]);

  return (
    <View style={styles.card}>
      <View style={styles.cabecera}>
        <Text style={styles.titulo}>Tu {anio} en cuadritos</Text>
        <Text style={styles.dato}>
          {activos.length} {activos.length === 1 ? "día activo" : "días activos"}
          {racha > 1 ? ` · mejor racha ${racha}` : ""}
        </Text>
      </View>
      <View style={styles.cuerpo}>
        <View style={styles.diasCol}>
          {DIAS_FILA.map((d, i) => (
            <Text key={i} style={styles.diaTexto}>
              {d}
            </Text>
          ))}
        </View>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={`Actividad de ${anio}`}
        >
          <View>
            <View style={styles.meses}>
              {etiquetas.map((e, i) =>
                e ? (
                  <Text key={i} style={[styles.mesTexto, { left: i * PASO }]} numberOfLines={1}>
                    {e}
                  </Text>
                ) : null,
              )}
            </View>
            <View style={styles.rejilla}>
              {semanas.map((s, i) => (
                <View key={i} style={styles.semana}>
                  {s.map((f, j) => {
                    if (!f) return <View key={j} style={styles.celdaVacia} />;
                    const futuro = f > hoyStr;
                    const total = totalDelDia(resumen[f]);
                    return (
                      <TouchableOpacity
                        key={j}
                        disabled={futuro}
                        onPress={() => onElegir(f)}
                        hitSlop={2}
                        accessibilityLabel={`${f}: ${total} ${total === 1 ? "registro" : "registros"}`}
                        style={[
                          styles.celda,
                          { backgroundColor: futuro ? "transparent" : COLORES[nivel(total)] },
                          futuro && styles.celdaFutura,
                          f === seleccionada && styles.celdaSeleccionada,
                        ]}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
      <View style={styles.leyenda}>
        <Text style={styles.leyendaTexto}>Menos</Text>
        {COLORES.map((c) => (
          <View key={c} style={[styles.celda, { backgroundColor: c, marginBottom: 0 }]} />
        ))}
        <Text style={styles.leyendaTexto}>Más</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginTop: espacio.xl,
  },
  cabecera: { marginBottom: espacio.md },
  titulo: { ...tipo.subtitulo, color: colors.text },
  dato: { ...tipo.pie, color: colors.textSecondary, marginTop: 2 },
  cuerpo: { flexDirection: "row" },
  diasCol: { marginTop: 16, marginRight: 4 },
  diaTexto: { height: PASO, fontSize: 9, lineHeight: CELDA, color: colors.textMuted },
  meses: { height: 16 },
  mesTexto: { position: "absolute", top: 0, width: 32, fontSize: 9, color: colors.textMuted },
  rejilla: { flexDirection: "row" },
  semana: { width: PASO },
  celda: { width: CELDA, height: CELDA, borderRadius: 3, marginBottom: HUECO },
  celdaVacia: { width: CELDA, height: CELDA, marginBottom: HUECO },
  celdaFutura: { borderWidth: 1, borderColor: colors.input },
  celdaSeleccionada: { borderWidth: 1.5, borderColor: colors.text },
  leyenda: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    marginTop: espacio.sm,
  },
  leyendaTexto: { fontSize: 10, color: colors.textMuted, marginHorizontal: 2 },
});
