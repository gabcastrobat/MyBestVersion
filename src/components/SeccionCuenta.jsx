import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../constants/colors";
import { bloqueoActivo, bloqueoDisponible, cambiarBloqueo } from "../storage/bloqueo";
import { exportarDatos } from "../sync/exportar";
import { useSesion } from "../sync/sesion";
import { Boton } from "./Boton";
import { BottomSheet } from "./BottomSheet";
import { Campo } from "./Campo";

// Bloque "Cuenta" del perfil: con qué cuenta estás, sincronizar, cambiar la
// contraseña, exportar tus datos, salir y borrar la cuenta.
export function SeccionCuenta() {
  const {
    usuario,
    sincronizando,
    ultimaSync,
    sincronizarAhora,
    salir,
    cambiarPassword,
    borrarCuenta,
  } = useSesion();
  const [aviso, setAviso] = useState(null);
  // null | "password" | "borrar"
  const [hoja, setHoja] = useState(null);
  const [exportando, setExportando] = useState(false);
  // Bloqueo con huella: null = el teléfono no puede (no se muestra la opción)
  const [bloqueo, setBloqueo] = useState(null);

  useEffect(() => {
    (async () => {
      if (await bloqueoDisponible()) setBloqueo(await bloqueoActivo());
    })().catch(() => {});
  }, []);

  async function alternarBloqueo(activo) {
    try {
      setBloqueo(await cambiarBloqueo(activo));
    } catch (e) {
      Alert.alert("Bloqueo con huella", e.message);
    }
  }

  async function exportar() {
    setExportando(true);
    try {
      await exportarDatos();
    } catch (e) {
      Alert.alert("No se pudo exportar", e.message);
    } finally {
      setExportando(false);
    }
  }

  async function sincronizar() {
    setAviso(null);
    const r = await sincronizarAhora();
    if (!r.ok) setAviso(r.error?.message ?? "No se pudo sincronizar.");
    else if (r.aviso) setAviso(r.aviso);
  }

  function confirmarSalir() {
    Alert.alert(
      "Cerrar sesión",
      "Tus datos quedan guardados en tu cuenta y se borran de este dispositivo. Vuelven al iniciar sesión.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Cerrar sesión", style: "destructive", onPress: () => cerrar(false) },
      ],
    );
  }

  async function cerrar(forzar) {
    try {
      await salir({ forzar });
    } catch (e) {
      Alert.alert("Cambios sin subir", e.message, [
        { text: "Cancelar", style: "cancel" },
        { text: "Cerrar y perderlos", style: "destructive", onPress: () => cerrar(true) },
      ]);
    }
  }

  function confirmarBorrar() {
    Alert.alert(
      "Borrar cuenta",
      "Se borran tu cuenta y TODOS tus datos de la nube y de este teléfono: hábitos, bitácoras, comidas, gastos, personaje... No se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Continuar", style: "destructive", onPress: () => setHoja("borrar") },
      ],
    );
  }

  const estado = sincronizando
    ? "Sincronizando…"
    : ultimaSync
      ? `Sincronizado a las ${ultimaSync.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
      : "Aún no se sincroniza en esta sesión";

  return (
    <View style={styles.card}>
      <Text style={styles.titulo}>Cuenta</Text>
      <Text style={styles.email}>{usuario?.email}</Text>
      <View style={styles.fila}>
        {sincronizando ? (
          <ActivityIndicator size="small" color={colors.textSecondary} />
        ) : (
          <Ionicons name="cloud-done-outline" size={16} color={colors.textSecondary} />
        )}
        <Text style={styles.estado}>{estado}</Text>
      </View>
      {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}

      <TouchableOpacity
        style={styles.boton}
        onPress={sincronizar}
        disabled={sincronizando}
        accessibilityRole="button"
      >
        <Ionicons name="sync-outline" size={18} color={colors.text} />
        <Text style={styles.botonTexto}>Sincronizar ahora</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.boton}
        onPress={() => setHoja("password")}
        accessibilityRole="button"
      >
        <Ionicons name="key-outline" size={18} color={colors.text} />
        <Text style={styles.botonTexto}>Cambiar contraseña</Text>
      </TouchableOpacity>
      {bloqueo !== null ? (
        <View style={styles.boton}>
          <Ionicons name="finger-print-outline" size={18} color={colors.text} />
          <Text style={[styles.botonTexto, { flex: 1 }]}>Bloquear con huella</Text>
          <Switch
            value={bloqueo}
            onValueChange={alternarBloqueo}
            trackColor={{ true: colors.accent }}
            accessibilityLabel="Bloquear la app con huella"
          />
        </View>
      ) : null}
      <TouchableOpacity
        style={styles.boton}
        onPress={exportar}
        disabled={exportando}
        accessibilityRole="button"
        accessibilityHint="Guarda un archivo con todos tus datos"
      >
        {exportando ? (
          <ActivityIndicator size="small" color={colors.text} />
        ) : (
          <Ionicons name="download-outline" size={18} color={colors.text} />
        )}
        <Text style={styles.botonTexto}>Exportar mis datos</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.boton} onPress={confirmarSalir} accessibilityRole="button">
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={[styles.botonTexto, { color: colors.danger }]}>Cerrar sesión</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.boton} onPress={confirmarBorrar} accessibilityRole="button">
        <Ionicons name="trash-outline" size={18} color={colors.danger} />
        <Text style={[styles.botonTexto, { color: colors.danger }]}>Borrar mi cuenta</Text>
      </TouchableOpacity>

      <HojaPassword
        visible={hoja === "password"}
        onClose={() => setHoja(null)}
        onGuardar={async (actual, nueva) => {
          await cambiarPassword(actual, nueva);
          setHoja(null);
          Alert.alert(
            "Contraseña cambiada",
            "En tus otros dispositivos tendrás que volver a iniciar sesión.",
          );
        }}
      />
      <HojaBorrar
        visible={hoja === "borrar"}
        onClose={() => setHoja(null)}
        onBorrar={borrarCuenta}
      />
    </View>
  );
}

// Formulario para cambiar la contraseña (pide la actual)
function HojaPassword({ visible, onClose, onGuardar }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  function cerrar() {
    setActual("");
    setNueva("");
    setError(null);
    onClose();
  }

  async function guardar() {
    setError(null);
    if (!actual) return setError("Escribe tu contraseña actual.");
    if (nueva.length < 8) return setError("La nueva debe tener al menos 8 caracteres.");
    if (nueva === actual) return setError("La nueva tiene que ser distinta.");
    setEnviando(true);
    try {
      await onGuardar(actual, nueva);
      setActual("");
      setNueva("");
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={cerrar} titulo="Cambiar contraseña">
      <Campo
        label="Contraseña actual"
        value={actual}
        onChangeText={setActual}
        secureTextEntry
        autoCapitalize="none"
      />
      <Campo
        label="Contraseña nueva"
        placeholder="Mínimo 8 caracteres"
        value={nueva}
        onChangeText={setNueva}
        secureTextEntry
        autoCapitalize="none"
        error={error}
      />
      {enviando ? (
        <ActivityIndicator color={colors.text} style={styles.cargando} />
      ) : (
        <Boton titulo="Guardar" onPress={guardar} />
      )}
      <Boton titulo="Cancelar" variante="texto" onPress={cerrar} />
    </BottomSheet>
  );
}

// Último paso para borrar la cuenta: confirmar con la contraseña
function HojaBorrar({ visible, onClose, onBorrar }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  function cerrar() {
    setPassword("");
    setError(null);
    onClose();
  }

  async function borrar() {
    setError(null);
    if (!password) return setError("Escribe tu contraseña para confirmar.");
    setEnviando(true);
    try {
      // Si sale bien, la sesión se cierra y esta pantalla desaparece
      await onBorrar(password);
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={cerrar} titulo="Borrar cuenta">
      <Text style={styles.advertencia}>
        Escribe tu contraseña para confirmar. Todo se borra para siempre.
      </Text>
      <Campo
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        error={error}
      />
      {enviando ? (
        <ActivityIndicator color={colors.danger} style={styles.cargando} />
      ) : (
        <TouchableOpacity
          style={styles.botonPeligro}
          onPress={borrar}
          accessibilityRole="button"
        >
          <Text style={styles.botonPeligroTexto}>Borrar mi cuenta para siempre</Text>
        </TouchableOpacity>
      )}
      <Boton titulo="Cancelar" variante="texto" onPress={cerrar} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginTop: 20 },
  titulo: { color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 4 },
  email: { color: colors.textSecondary, fontSize: 14, marginBottom: 10 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  estado: { color: colors.textSecondary, fontSize: 13 },
  aviso: { color: colors.warning, fontSize: 13, marginBottom: 8 },
  boton: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
  botonTexto: { color: colors.text, fontSize: 15, fontWeight: "500" },
  advertencia: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  cargando: { marginVertical: 14 },
  botonPeligro: {
    backgroundColor: colors.danger,
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  botonPeligroTexto: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
