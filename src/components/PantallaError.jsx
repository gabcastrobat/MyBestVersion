import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/colors";
import { EstadoError } from "./EstadoError";

/**
 * Lo que se ve cuando una pantalla revienta, en vez de cerrarse la app.
 *
 * Expo Router envuelve cada ruta que exporta `ErrorBoundary` en un límite de
 * errores de React: si algo lanza al dibujar esa pantalla (o lo que hay
 * debajo), se muestra esto y "Reintentar" la vuelve a dibujar.
 *   - Cada pantalla de app/ lo re-exporta: el error se queda en esa pantalla
 *     y la barra de pestañas sigue funcionando.
 *   - app/_layout.tsx también: es la red de seguridad de todo lo demás.
 *
 * Los datos no se tocan: están guardados en el teléfono y en la nube.
 *
 * @param {{ error: Error, retry: () => Promise<void> }} props
 */
export function ErrorBoundary({ error, retry }) {
  useEffect(() => {
    // Sin servicio de reporte de errores todavía: al menos queda en el log
    console.log("Error en pantalla:", error);
  }, [error]);

  return (
    <View style={styles.pantalla}>
      <EstadoError
        mensaje="Esta pantalla tuvo un error inesperado. Tus datos están a salvo."
        onReintentar={retry}
      />
      {/* En desarrollo se ve el error real para poder arreglarlo */}
      {__DEV__ && error?.message ? (
        <Text style={styles.detalle} selectable>
          {error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    padding: 16,
  },
  detalle: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 12,
  },
});
