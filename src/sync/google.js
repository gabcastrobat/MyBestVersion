import { Platform, TurboModuleRegistry } from "react-native";

// Inicio de sesión con Google (SDK nativo de Google en Android/iOS).
// La app solo consigue el "ID token"; quien decide es el servidor, que
// comprueba la firma de Google (ver src/server/google.ts).
//
// Hace falta:
//  - EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: el client ID de tipo "Web" del
//    proyecto de Google Cloud (no es secreto: va dentro de la app).
//  - Un build que traiga el módulo nativo (no funciona en Expo Go ni en web).
// Si falta algo, el botón de Google simplemente no aparece.

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";

let modulo; // undefined = sin revisar; null = no disponible
let configurado = false;

function sdk() {
  if (modulo !== undefined) return modulo;
  modulo = null;
  if (Platform.OS === "web" || !WEB_CLIENT_ID) return modulo;
  // Un build viejo sin el módulo nativo no debe romper la pantalla de inicio
  if (!TurboModuleRegistry.get("RNGoogleSignin")) return modulo;
  try {
    modulo = require("@react-native-google-signin/google-signin");
  } catch {
    modulo = null;
  }
  return modulo;
}

function configurar(g) {
  if (configurado) return;
  g.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
  configurado = true;
}

export function googleDisponible() {
  return !!sdk();
}

/**
 * Abre el selector de cuentas de Google.
 * @returns {Promise<string|null>} el ID token, o null si la persona canceló
 */
export async function pedirTokenGoogle() {
  const g = sdk();
  if (!g) throw new Error("El inicio con Google no está disponible en esta versión de la app.");
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = g;
  configurar(g);
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await GoogleSignin.signIn();
    if (!isSuccessResponse(r)) return null; // canceló
    if (!r.data.idToken) throw new Error("Google no devolvió el token. Revisa la configuración.");
    return r.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED) return null;
      if (e.code === statusCodes.IN_PROGRESS) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error("Este teléfono necesita Google Play Services actualizado.");
      }
      // DEVELOPER_ERROR (10): falta el client ID Android con la huella SHA-1
      // del certificado con que se firmó este build
      if (String(e.code) === "10" || /DEVELOPER_ERROR/.test(String(e.message))) {
        throw new Error(
          "Google no reconoce esta app todavía (falta registrar su huella SHA-1 en Google Cloud).",
        );
      }
    }
    throw new Error(e?.message || "No se pudo entrar con Google.");
  }
}

/** Olvida la cuenta elegida, para que la próxima vez pregunte cuál usar. */
export async function cerrarGoogle() {
  const g = sdk();
  if (!g) return;
  try {
    configurar(g);
    await g.GoogleSignin.signOut();
  } catch {}
}
