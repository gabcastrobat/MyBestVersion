import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import {
  ACTIVIDAD,
  calcularMetas,
  ENFOQUES,
  errorPerfil,
  OBJETIVOS,
} from "../../comida/calculos";
import { colors } from "../../constants/colors";
import { Boton } from "../Boton";
import { BottomSheet } from "../BottomSheet";
import { Campo } from "../Campo";
import { Chips } from "../Chips";

const opciones = (obj) =>
  Object.entries(obj).map(([valor, o]) => ({ valor, texto: o.nombre }));

/**
 * Metas del día. Dos caminos: la calculadora (con tus datos) o a mano.
 * La calculadora usa Mifflin-St Jeor; es una estimación, no una receta médica.
 */
export function EditorMetas({ visible, onCerrar, metas, perfil, onGuardar }) {
  const [modo, setModo] = useState("calcular");
  const [enfoque, setEnfoque] = useState(metas.enfoque ?? "equilibrado");
  const [p, setP] = useState({
    sexo: perfil?.sexo ?? "",
    edad: perfil?.edad ? String(perfil.edad) : "",
    alturaCm: perfil?.alturaCm ? String(perfil.alturaCm) : "",
    pesoKg: perfil?.pesoKg ? String(perfil.pesoKg) : "",
    actividad: perfil?.actividad ?? "ligera",
    objetivo: perfil?.objetivo ?? "mantener",
  });
  const [manual, setManual] = useState({
    calorias: String(metas.calorias),
    proteina: String(metas.proteina),
    carbohidratos: String(metas.carbohidratos),
    grasa: String(metas.grasa),
    aguaMl: String(metas.aguaMl),
  });
  const [error, setError] = useState("");

  const perfilNum = {
    ...p,
    edad: Number(p.edad),
    alturaCm: Number(p.alturaCm),
    pesoKg: Number(String(p.pesoKg).replace(",", ".")),
  };
  const errorCalc = errorPerfil(perfilNum);
  const vista = errorCalc ? null : calcularMetas(perfilNum, enfoque);

  async function guardar() {
    setError("");
    try {
      if (modo === "calcular") {
        if (errorCalc) return setError(errorCalc);
        await onGuardar(vista, perfilNum);
      } else {
        await onGuardar({ ...manual, enfoque }, null);
      }
    } catch (e) {
      setError(e.message);
    }
  }

  const set = (campo) => (v) => setP((x) => ({ ...x, [campo]: v }));

  return (
    <BottomSheet
      visible={visible}
      onClose={onCerrar}
      titulo="Tus metas"
      style={{ maxHeight: "92%" }}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Chips
          opciones={[
            {
              valor: "calcular",
              texto: "Calcular por mí",
              icono: "calculator-outline",
            },
            { valor: "manual", texto: "Poner a mano", icono: "create-outline" },
          ]}
          valor={modo}
          onCambiar={setModo}
        />

        <Text style={styles.label}>Enfoque</Text>
        <Chips
          opciones={opciones(ENFOQUES)}
          valor={enfoque}
          onCambiar={setEnfoque}
        />

        {modo === "calcular" ? (
          <>
            <Text style={styles.label}>Sexo (para la fórmula)</Text>
            <Chips
              opciones={[
                { valor: "mujer", texto: "Mujer" },
                { valor: "hombre", texto: "Hombre" },
              ]}
              valor={p.sexo}
              onCambiar={set("sexo")}
            />
            <View style={styles.fila}>
              <View style={styles.col}>
                <Campo
                  label="Edad"
                  value={p.edad}
                  onChangeText={set("edad")}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.col}>
                <Campo
                  label="Altura (cm)"
                  value={p.alturaCm}
                  onChangeText={set("alturaCm")}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.col}>
                <Campo
                  label="Peso (kg)"
                  value={p.pesoKg}
                  onChangeText={set("pesoKg")}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <Text style={styles.label}>Actividad</Text>
            <Chips
              opciones={opciones(ACTIVIDAD)}
              valor={p.actividad}
              onCambiar={set("actividad")}
            />
            <Text style={styles.label}>Objetivo</Text>
            <Chips
              opciones={opciones(OBJETIVOS)}
              valor={p.objetivo}
              onCambiar={set("objetivo")}
            />

            {vista ? (
              <View style={styles.vista}>
                <Text style={styles.vistaKcal}>
                  {vista.calorias} kcal al día
                </Text>
                <Text style={styles.vistaMacros}>
                  Proteína {vista.proteina} g · Carbos {vista.carbohidratos} g ·
                  Grasa {vista.grasa} g
                </Text>
                <Text style={styles.vistaMacros}>
                  Agua {vista.aguaMl / 1000} L
                </Text>
              </View>
            ) : null}
            <Text style={styles.aviso}>
              Es una estimación general. Si tienes una condición de salud,
              embarazo o una meta muy exigente, consulta con un profesional.
            </Text>
          </>
        ) : (
          <>
            <Campo
              label="Calorías (kcal)"
              value={manual.calorias}
              onChangeText={(v) => setManual((m) => ({ ...m, calorias: v }))}
              keyboardType="number-pad"
            />
            <View style={styles.fila}>
              {[
                ["proteina", "Proteína g"],
                ["carbohidratos", "Carbos g"],
                ["grasa", "Grasa g"],
              ].map(([k, label]) => (
                <View key={k} style={styles.col}>
                  <Campo
                    label={label}
                    value={manual[k]}
                    onChangeText={(v) => setManual((m) => ({ ...m, [k]: v }))}
                    keyboardType="number-pad"
                  />
                </View>
              ))}
            </View>
            <Campo
              label="Agua (ml)"
              value={manual.aguaMl}
              onChangeText={(v) => setManual((m) => ({ ...m, aguaMl: v }))}
              keyboardType="number-pad"
            />
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Boton titulo="Guardar metas" onPress={guardar} />
        <Boton titulo="Cancelar" variante="texto" onPress={onCerrar} />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textSecondary, fontSize: 13, marginBottom: 8 },
  fila: { flexDirection: "row", gap: 8 },
  col: { flex: 1 },
  vista: {
    backgroundColor: colors.input,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    marginBottom: 8,
  },
  vistaKcal: { color: colors.success, fontSize: 22, fontWeight: "800" },
  vistaMacros: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  aviso: {
    color: colors.textMuted,
    fontSize: 11,
    marginBottom: 12,
    lineHeight: 15,
  },
  error: { color: colors.danger, fontSize: 13, marginBottom: 10 },
});
