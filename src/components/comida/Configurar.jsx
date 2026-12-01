import { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "../../constants/colors";
import { ACTIVIDAD, OBJETIVOS, calcularMetas } from "../../storage/comida";
import { Boton } from "../Boton";
import { BottomSheet } from "../BottomSheet";
import { Campo } from "../Campo";

/**
 * Perfil nutricional → metas diarias. También permite escribir las metas
 * a mano (por ejemplo, si te las dio un nutricionista).
 */
export function ConfigurarComida({ visible, onClose, ajustes, onGuardar }) {
  const p = ajustes?.perfil;
  const [modo, setModo] = useState("perfil"); // perfil | manual
  const [f, setF] = useState({
    sexo: p?.sexo ?? "mujer",
    edad: p?.edad ? String(p.edad) : "",
    alturaCm: p?.alturaCm ? String(p.alturaCm) : "",
    pesoKg: p?.pesoKg ? String(p.pesoKg) : "",
    actividad: p?.actividad ?? "ligero",
    objetivo: p?.objetivo ?? "mantener",
  });
  const m = ajustes?.metas;
  const [metas, setMetas] = useState({
    calorias: m?.calorias ? String(m.calorias) : "2000",
    proteina: m?.proteina ? String(m.proteina) : "100",
    carbohidratos: m?.carbohidratos ? String(m.carbohidratos) : "230",
    grasa: m?.grasa ? String(m.grasa) : "65",
    aguaMl: m?.aguaMl ? String(m.aguaMl) : "2000",
  });
  const [error, setError] = useState("");
  const set = (c) => setF((x) => ({ ...x, ...c }));

  const perfil = {
    sexo: f.sexo,
    edad: Number(f.edad),
    alturaCm: Number(f.alturaCm),
    pesoKg: Number(f.pesoKg.replace(",", ".")),
    actividad: f.actividad,
    objetivo: f.objetivo,
  };
  const valido =
    perfil.edad >= 13 && perfil.edad <= 100 &&
    perfil.alturaCm >= 100 && perfil.alturaCm <= 250 &&
    perfil.pesoKg >= 30 && perfil.pesoKg <= 300;
  const vista = valido ? calcularMetas(perfil) : null;

  async function guardar() {
    setError("");
    try {
      if (modo === "perfil") {
        if (!valido) return setError("Revisa edad (13-100), altura (100-250 cm) y peso (30-300 kg).");
        await onGuardar({ perfil });
      } else {
        const n = Object.fromEntries(Object.entries(metas).map(([k, v]) => [k, Math.round(Number(v) || 0)]));
        if (n.calorias < 800 || n.calorias > 6000) return setError("Las calorías van de 800 a 6000.");
        await onGuardar({ metas: n });
      }
      onClose();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Tus metas" style={{ maxHeight: "92%" }}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={styles.chips}>
          <Chip activo={modo === "perfil"} texto="Calcular por mí" onPress={() => setModo("perfil")} />
          <Chip activo={modo === "manual"} texto="Escribirlas" onPress={() => setModo("manual")} />
        </View>

        {modo === "perfil" ? (
          <>
            <Text style={styles.label}>Sexo biológico (para el cálculo)</Text>
            <View style={styles.chips}>
              <Chip activo={f.sexo === "mujer"} texto="Mujer" onPress={() => set({ sexo: "mujer" })} />
              <Chip activo={f.sexo === "hombre"} texto="Hombre" onPress={() => set({ sexo: "hombre" })} />
            </View>
            <View style={styles.fila3}>
              <View style={{ flex: 1 }}>
                <Campo label="Edad" value={f.edad} onChangeText={(edad) => set({ edad: edad.replace(/\D/g, "") })} keyboardType="number-pad" maxLength={3} />
              </View>
              <View style={{ flex: 1 }}>
                <Campo label="Altura cm" value={f.alturaCm} onChangeText={(alturaCm) => set({ alturaCm: alturaCm.replace(/\D/g, "") })} keyboardType="number-pad" maxLength={3} />
              </View>
              <View style={{ flex: 1 }}>
                <Campo label="Peso kg" value={f.pesoKg} onChangeText={(pesoKg) => set({ pesoKg })} keyboardType="decimal-pad" maxLength={5} />
              </View>
            </View>
            <Text style={styles.label}>Actividad</Text>
            {Object.entries(ACTIVIDAD).map(([k, a]) => (
              <TouchableOpacity
                key={k}
                style={[styles.opcion, f.actividad === k && styles.opcionActiva]}
                onPress={() => set({ actividad: k })}
                accessibilityRole="radio"
                accessibilityState={{ selected: f.actividad === k }}
              >
                <Text style={styles.opcionTitulo}>{a.nombre}</Text>
                <Text style={styles.sub}>{a.sub}</Text>
              </TouchableOpacity>
            ))}
            <Text style={styles.label}>Objetivo</Text>
            <View style={styles.chips}>
              {Object.entries(OBJETIVOS).map(([k, o]) => (
                <Chip key={k} activo={f.objetivo === k} texto={o.nombre} onPress={() => set({ objetivo: k })} />
              ))}
            </View>
            {vista ? (
              <View style={styles.vista}>
                <Text style={styles.vistaKcal}>{vista.calorias} kcal / día</Text>
                <Text style={styles.sub}>
                  Proteína {vista.proteina} g · Carbos {vista.carbohidratos} g · Grasa {vista.grasa} g · Agua {vista.aguaMl / 1000} L
                </Text>
                <Text style={[styles.sub, { marginTop: 6 }]}>
                  Es una estimación (fórmula Mifflin-St Jeor), no reemplaza a un profesional de la salud.
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            {[
              ["calorias", "Calorías (kcal)"],
              ["proteina", "Proteína (g)"],
              ["carbohidratos", "Carbohidratos (g)"],
              ["grasa", "Grasa (g)"],
              ["aguaMl", "Agua (ml)"],
            ].map(([k, label]) => (
              <Campo
                key={k}
                label={label}
                value={metas[k]}
                onChangeText={(v) => setMetas((x) => ({ ...x, [k]: v.replace(/\D/g, "") }))}
                keyboardType="number-pad"
                maxLength={5}
              />
            ))}
          </>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Boton titulo="Guardar" onPress={guardar} />
        <Boton titulo="Cancelar" variante="texto" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}

function Chip({ activo, texto, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.chip, activo && styles.chipActivo]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
    >
      <Text style={[styles.chipTexto, activo && styles.chipTextoActivo]}>{texto}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textSecondary, fontSize: 13, marginTop: 14, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: colors.input, borderRadius: 10, paddingHorizontal: 14, minHeight: 40, justifyContent: "center" },
  chipActivo: { backgroundColor: colors.primary },
  chipTexto: { color: colors.text, fontWeight: "600" },
  chipTextoActivo: { color: colors.onPrimary },
  fila3: { flexDirection: "row", gap: 8 },
  opcion: { backgroundColor: colors.input, borderRadius: 12, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: "transparent" },
  opcionActiva: { borderColor: colors.success },
  opcionTitulo: { color: colors.text, fontWeight: "600" },
  sub: { color: colors.textSecondary, fontSize: 12 },
  vista: { backgroundColor: colors.input, borderRadius: 14, padding: 14, marginVertical: 14 },
  vistaKcal: { color: colors.success, fontSize: 22, fontWeight: "800", marginBottom: 4 },
  error: { color: colors.danger, fontSize: 13, marginBottom: 10 },
});
