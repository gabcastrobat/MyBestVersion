import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../constants/colors";

export const COLORES_MACROS = {
  calorias: "#44ff88",
  proteina: "#ff6b6b",
  carbohidratos: "#ffaa00",
  grasa: "#44ccff",
};

function Macro({ nombre, valor, meta, color }) {
  const pct = meta > 0 ? Math.min(1, valor / meta) : 0;
  return (
    <View
      style={styles.macro}
      accessible
      accessibilityLabel={`${nombre}: ${Math.round(valor)} de ${meta} gramos`}
    >
      <Text style={styles.macroNombre}>{nombre}</Text>
      <Text style={styles.macroValor}>
        {Math.round(valor)}
        <Text style={styles.macroMeta}>/{meta} g</Text>
      </Text>
      <View style={styles.barra}>
        <View
          style={[
            styles.relleno,
            { width: `${pct * 100}%`, backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

/**
 * Calorías del día (consumidas, meta y lo que queda) y las tres macros.
 * Pasarse se muestra en otro color, pero sin rojo de alarma: es información.
 */
export function ResumenDia({ totales, metas }) {
  const restante = Math.round(metas.calorias - totales.calorias);
  const pct =
    metas.calorias > 0 ? Math.min(1, totales.calorias / metas.calorias) : 0;
  const pasado = restante < 0;

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View>
          <Text style={styles.grande}>
            {Math.abs(restante).toLocaleString("es-CO")}
          </Text>
          <Text style={styles.sub}>
            {pasado ? "kcal por encima" : "kcal restantes"}
          </Text>
        </View>
        <View style={styles.derecha}>
          <Text style={styles.linea}>
            Comidas{" "}
            <Text style={styles.negrita}>{Math.round(totales.calorias)}</Text>
          </Text>
          <Text style={styles.linea}>
            Meta <Text style={styles.negrita}>{metas.calorias}</Text>
          </Text>
        </View>
      </View>
      <View
        style={styles.barraGrande}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Calorías del día"
        accessibilityValue={{
          min: 0,
          max: metas.calorias,
          now: Math.round(totales.calorias),
        }}
      >
        <View
          style={[
            styles.relleno,
            {
              width: `${pct * 100}%`,
              backgroundColor: pasado
                ? colors.warning
                : COLORES_MACROS.calorias,
            },
          ]}
        />
      </View>
      <View style={styles.macros}>
        <Macro
          nombre="Proteína"
          valor={totales.proteina}
          meta={metas.proteina}
          color={COLORES_MACROS.proteina}
        />
        <Macro
          nombre="Carbos"
          valor={totales.carbohidratos}
          meta={metas.carbohidratos}
          color={COLORES_MACROS.carbohidratos}
        />
        <Macro
          nombre="Grasa"
          valor={totales.grasa}
          meta={metas.grasa}
          color={COLORES_MACROS.grasa}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 10,
  },
  grande: { color: colors.text, fontSize: 34, fontWeight: "800" },
  sub: { color: colors.textSecondary, fontSize: 13 },
  derecha: { alignItems: "flex-end", gap: 2 },
  linea: { color: colors.textSecondary, fontSize: 13 },
  negrita: { color: colors.text, fontWeight: "700" },
  barraGrande: {
    height: 10,
    backgroundColor: colors.input,
    borderRadius: 5,
    overflow: "hidden",
    marginBottom: 14,
  },
  macros: { flexDirection: "row", gap: 12 },
  macro: { flex: 1 },
  macroNombre: { color: colors.textSecondary, fontSize: 12 },
  macroValor: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginVertical: 2,
  },
  macroMeta: { color: colors.textMuted, fontSize: 12, fontWeight: "400" },
  barra: {
    height: 5,
    backgroundColor: colors.input,
    borderRadius: 3,
    overflow: "hidden",
  },
  relleno: { height: "100%", borderRadius: 3 },
});
