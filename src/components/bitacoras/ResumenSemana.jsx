import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ANIMO_POR_CLAVE } from "../../constants/bitacoras";
import { colors } from "../../constants/colors";
import { diasDeLaSemana, hoy } from "../../utils/fechas";
import { animoFrecuente, calcularRacha } from "./utiles";

const LETRAS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Tarjeta superior: racha, entradas del mes, ánimo del mes y la semana
 * día por día. Tocar un día filtra la lista a ese día (otro toque lo quita).
 */
export function ResumenSemana({ bitacoras, diaFiltro, onElegirDia }) {
  const h = hoy();
  const semana = diasDeLaSemana();
  const mes = h.slice(0, 7);
  const delMes = bitacoras.filter((b) => b.fecha.startsWith(mes));
  const racha = calcularRacha(bitacoras);
  const animoMes = animoFrecuente(delMes);

  // La lista viene ordenada de más reciente a más vieja: la primera
  // entrada que aparece de cada día es la última que se escribió.
  const ultimaDelDia = {};
  for (const b of bitacoras) {
    if (!ultimaDelDia[b.fecha]) ultimaDelDia[b.fecha] = b;
  }

  return (
    <View style={styles.card}>
      <View style={styles.stats}>
        <Stat valor={`🔥 ${racha}`} label={racha === 1 ? "día seguido" : "días seguidos"} />
        <View style={styles.sep} />
        <Stat valor={delMes.length} label="este mes" />
        <View style={styles.sep} />
        <Stat
          valor={animoMes ? animoMes.emoji : "—"}
          label={animoMes ? `ánimo: ${animoMes.nombre.toLowerCase()}` : "sin ánimo aún"}
        />
      </View>

      <View style={styles.semana}>
        {semana.map((fecha, i) => {
          const entrada = ultimaDelDia[fecha];
          const animo = entrada?.animo ? ANIMO_POR_CLAVE[entrada.animo] : null;
          const futuro = fecha > h;
          const esHoy = fecha === h;
          const elegido = fecha === diaFiltro;
          return (
            <TouchableOpacity
              key={fecha}
              style={styles.dia}
              disabled={futuro || !entrada}
              onPress={() => onElegirDia(elegido ? null : fecha)}
              accessibilityRole="button"
              accessibilityState={{ selected: elegido, disabled: futuro || !entrada }}
              accessibilityLabel={`${fecha}${entrada ? ", con entrada" : ", sin entrada"}`}
            >
              <Text style={[styles.letra, esHoy && styles.letraHoy]}>
                {LETRAS[i]}
              </Text>
              <View
                style={[
                  styles.circulo,
                  entrada && {
                    backgroundColor: (animo?.color ?? colors.textSecondary) + "26",
                    borderColor: animo?.color ?? colors.textSecondary,
                  },
                  esHoy && !entrada && styles.circuloHoy,
                  elegido && styles.circuloElegido,
                  futuro && styles.futuro,
                ]}
              >
                {entrada ? (
                  animo ? (
                    <Text style={styles.emoji}>{animo.emoji}</Text>
                  ) : (
                    <View style={styles.punto} />
                  )
                ) : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function Stat({ valor, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValor}>{valor}</Text>
      <Text style={styles.statLabel}>{label}</Text>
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
  stats: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValor: { color: colors.text, fontSize: 20, fontWeight: "700" },
  statLabel: { color: colors.textSecondary, fontSize: 11 },
  sep: { width: 1, height: 30, backgroundColor: colors.border },
  semana: { flexDirection: "row", justifyContent: "space-between" },
  dia: { alignItems: "center", gap: 6, minWidth: 40, minHeight: 48 },
  letra: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  letraHoy: { color: colors.text },
  circulo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  circuloHoy: { borderColor: colors.text, borderStyle: "dashed" },
  circuloElegido: { borderWidth: 2.5, borderColor: colors.text },
  futuro: { opacity: 0.35 },
  emoji: { fontSize: 17 },
  punto: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.textSecondary,
  },
});
