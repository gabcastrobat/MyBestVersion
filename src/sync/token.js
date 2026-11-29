import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// El token de sesión va en el almacén cifrado del sistema (Keystore en
// Android). Si el build instalado aún no trae expo-secure-store (hay que
// recompilarlo) o estamos en web, se usa AsyncStorage para no romper nada.
const K = "sesion_token";

function secureStore() {
  if (Platform.OS === "web") return null;
  try {
    const m = require("expo-secure-store");
    return m?.getItemAsync ? m : null;
  } catch {
    return null;
  }
}

export async function leerToken() {
  const ss = secureStore();
  try {
    if (ss) return await ss.getItemAsync(K);
  } catch {}
  return AsyncStorage.getItem(K);
}

export async function guardarToken(token) {
  const ss = secureStore();
  try {
    if (ss) return await ss.setItemAsync(K, token);
  } catch {}
  return AsyncStorage.setItem(K, token);
}

export async function borrarToken() {
  const ss = secureStore();
  try {
    if (ss) await ss.deleteItemAsync(K);
  } catch {}
  await AsyncStorage.removeItem(K);
}
