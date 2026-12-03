import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";

const ALTO = 96;

const corto = (n) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toLocaleString("es-CO", { maximumFractionDigits: 1 })}M`
    : n >= 1000
      ? `${Math.round(n / 1000)}k`
      : `${Math.round(n)}`;

/**
 * Barras con el total de los últimos meses. Tocar una lleva a ese mes.
 *
 * @param {Array<{ clave: string, etiqueta: string, total: number, desplazamiento: number }>} meses
 *        del más viejo al más nuevo
 * @param {number}      seleccionado  desplazamiento del mes que se ve
 * @param {number|null} presupuesto   dibuja una línea de referencia
 * @param {Function}    onElegir      (desplazamiento) => void
 */
export function BarrasMeses({ meses, seleccionado, presupuesto, onElegir }) {
  const maximo = Math.max(1, presupuesto ?? 0, ...meses.map((m) => m.total));
  if (meses.every((m) => m.total === 0)) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.titulo}>Últimos meses</Text>
      <View style={styles.grafica}>
        {presupuesto ? (
          <View
            style={[styles.linea, { bottom: (presupuesto / maximo) * ALTO + 18 }]}
            pointerEvents="none"
          />
        ) : null}
        {meses.map((m) => {
          const activo = m.desplazamiento === seleccionado;
          const pasado = presupuesto && m.total > presupuesto;
          return (
            <TouchableOpacity
              key={m.clave}
              style={styles.columna}
              onPress={() => onElegir(m.desplazamiento)}
              accessibilityRole="button"
              accessibilityLabel={`${m.etiqueta}: $${Math.round(m.total).toLocaleString("es-CO")}`}
              accessibilityState={{ selected: activo }}
            >
              <Text style={[styles.valor, activo && styles.valorActivo]}>
                {m.total > 0 ? corto(m.total) : ""}
              </Text>
              <View
                style={[
                  styles.barra,
                  {
                    height: Math.max(m.total > 0 ? 4 : 0, (m.total / maximo) * ALTO),
                    backgroundColor: pasado
                      ? colors.danger
                      : activo
                        ? colors.primary
                        : colors.input,
                  },
                ]}
              />
              <Text style={[styles.mes, activo && styles.valorActivo]}>{m.etiqueta}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.lg,
    marginBottom: espacio.lg,
  },
  titulo: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginBottom: espacio.md,
  },
  grafica: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: espacio.sm,
    height: ALTO + 36,
  },
  linea: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.textMuted,
  },
  columna: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 4 },
  barra: { width: "70%", borderRadius: 4 },
  valor: { fontSize: 10, color: colors.textMuted },
  valorActivo: { color: colors.text, fontWeight: "700" },
  mes: { fontSize: 11, color: colors.textSecondary, textTransform: "capitalize" },
});
