import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/colors";
import { espacio, tipo } from "../constants/tema";
import { autenticar, bloqueoActivo } from "../storage/bloqueo";
import { Boton } from "./Boton";

// Tiempo en segundo plano a partir del cual se vuelve a pedir la huella.
// Con menos, abrir la cámara o el menú de compartir no te bloquea.
const GRACIA_MS = 30_000;

/**
 * Tapa la app con una pantalla de bloqueo si el bloqueo con huella está
 * activo. La app sigue montada debajo (no se pierde lo que estabas haciendo).
 */
export function BloqueoApp({ children }) {
  // null = revisando; true/false = bloqueada o no
  const [bloqueada, setBloqueada] = useState(null);
  const enFondoDesde = useRef(null);
  const pidiendo = useRef(false);

  async function desbloquear() {
    if (pidiendo.current) return;
    pidiendo.current = true;
    try {
      if (await autenticar()) setBloqueada(false);
    } finally {
      pidiendo.current = false;
    }
  }

  // Al abrir
  useEffect(() => {
    bloqueoActivo().then((activo) => {
      setBloqueada(activo);
      if (activo) desbloquear();
    });
  }, []);

  // Al volver de segundo plano después de un rato
  useEffect(() => {
    const sub = AppState.addEventListener("change", async (s) => {
      if (s === "background") {
        enFondoDesde.current = Date.now();
        return;
      }
      if (s !== "active" || enFondoDesde.current === null) return;
      const fuera = Date.now() - enFondoDesde.current;
      enFondoDesde.current = null;
      if (fuera < GRACIA_MS || !(await bloqueoActivo())) return;
      setBloqueada(true);
      desbloquear();
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={styles.raiz}>
      {children}
      {bloqueada !== false ? (
        <View style={styles.tapa} accessibilityViewIsModal>
          {bloqueada ? (
            <>
              <Ionicons name="finger-print" size={64} color={colors.accent} />
              <Text style={styles.titulo}>MyBestVersion está bloqueada</Text>
              <Text style={styles.sub}>Usa tu huella, tu rostro o el código del teléfono.</Text>
              <Boton titulo="Desbloquear" onPress={desbloquear} style={styles.boton} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  tapa: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: espacio.xl,
    gap: espacio.md,
  },
  titulo: { ...tipo.titulo, color: colors.text, textAlign: "center" },
  sub: { ...tipo.cuerpo, color: colors.textSecondary, textAlign: "center" },
  boton: { alignSelf: "stretch", marginTop: espacio.lg },
});
