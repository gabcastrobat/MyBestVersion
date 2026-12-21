import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { TabGastos } from "../src/components/gastos/TabGastos";
import { TabIngresos } from "../src/components/gastos/TabIngresos";
import { TabPlata } from "../src/components/gastos/TabPlata";
import { colors } from "../src/constants/colors";
import { espacio } from "../src/constants/tema";

// Plata en tres pestañas: el resumen con bolsillos, lo que sale y lo que entra
const TABS = ["Mi plata", "Gastos", "Ingresos"];

export default function GastosScreen() {
  // /gastos?tab=Gastos abre directo esa pestaña (ej: desde el widget de Hoy)
  const { tab: tabInicial } = useLocalSearchParams();
  const [tab, setTab] = useState(TABS.includes(tabInicial) ? tabInicial : "Mi plata");
  // Sube para pedirle a la pestaña que abra su hoja de "nuevo"
  const [pedirNuevo, setPedirNuevo] = useState(0);

  function irA(t, nuevo = false) {
    setTab(t);
    setPedirNuevo(nuevo ? (n) => n + 1 : 0);
  }

  return (
    <View style={styles.container}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((t) => (
          <TouchableOpacity
            key={t}
            style={styles.tab}
            onPress={() => irA(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
          >
            <Text style={[styles.tabTexto, tab === t && styles.tabTextoActivo]}>{t}</Text>
            <View style={[styles.subrayado, tab === t && styles.subrayadoActivo]} />
          </TouchableOpacity>
        ))}
      </View>
      {tab === "Mi plata" ? <TabPlata onNuevo={(t) => irA(t, true)} /> : null}
      {tab === "Gastos" ? <TabGastos pedirNuevo={pedirNuevo} /> : null}
      {tab === "Ingresos" ? <TabIngresos pedirNuevo={pedirNuevo} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  tabs: {
    flexDirection: "row",
    paddingHorizontal: espacio.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.input,
  },
  tab: { flex: 1, alignItems: "center", paddingTop: espacio.md, minHeight: 48 },
  tabTexto: { color: colors.textSecondary, fontSize: 15, fontWeight: "600" },
  tabTextoActivo: { color: colors.text },
  subrayado: { height: 3, width: "60%", borderRadius: 2, marginTop: espacio.sm },
  subrayadoActivo: { backgroundColor: colors.accent },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
