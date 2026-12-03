import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// Bloqueo con huella / Face ID (o el PIN del teléfono como respaldo).
// Es una preferencia de ESTE teléfono: no se sincroniza.
//
// expo-local-authentication es nativo: si el build instalado todavía no lo
// trae (hay que recompilar), la opción no aparece y la app abre normal.

const K = "bloqueo_huella";

function modulo() {
  if (Platform.OS === "web") return null;
  try {
    return require("expo-local-authentication");
  } catch {
    return null;
  }
}

/** ¿El teléfono puede bloquear? (sensor + huella/rostro o PIN configurado) */
export async function bloqueoDisponible() {
  const LA = modulo();
  if (!LA) return false;
  try {
    const [hardware, inscrito] = await Promise.all([LA.hasHardwareAsync(), LA.isEnrolledAsync()]);
    return hardware && inscrito;
  } catch {
    return false;
  }
}

export async function bloqueoActivo() {
  return (await AsyncStorage.getItem(K)) === "1";
}

/** Pide la huella. Devuelve true si se desbloqueó. */
export async function autenticar(mensaje = "Desbloquea MyBestVersion") {
  const LA = modulo();
  if (!LA) return true; // sin el módulo no hay cómo bloquear: no se deja a nadie afuera
  try {
    const r = await LA.authenticateAsync({
      promptMessage: mensaje,
      cancelLabel: "Cancelar",
      fallbackLabel: "Usar código",
    });
    return r.success;
  } catch {
    return false;
  }
}

/**
 * Prende o apaga el bloqueo. Para prenderlo se pide la huella primero, así
 * nadie se queda bloqueado por un sensor que no funciona.
 * Lanza Error con mensaje legible si no se pudo.
 */
export async function cambiarBloqueo(activo) {
  if (!activo) {
    await AsyncStorage.removeItem(K);
    return false;
  }
  if (!(await bloqueoDisponible())) {
    throw new Error(
      "Este teléfono no tiene huella, rostro ni código de bloqueo configurado.",
    );
  }
  if (!(await autenticar("Confirma para activar el bloqueo"))) {
    throw new Error("No se confirmó la huella. El bloqueo sigue apagado.");
  }
  await AsyncStorage.setItem(K, "1");
  return true;
}
