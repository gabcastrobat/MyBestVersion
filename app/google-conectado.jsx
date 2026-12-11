import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { colors } from "../src/constants/colors";

// Vuelta de Google (mybestversion://google-conectado?ok=1). Normalmente la
// recibe la pestaña del navegador y esta pantalla ni se ve; si Android abre
// la app por el enlace, se regresa al calendario (donde está la hoja abierta).
export default function GoogleConectado() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/calendario");
  }, [router]);
  return (
    <View style={styles.pantalla}>
      <ActivityIndicator color={colors.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
});
