import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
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
import { problemaPassword } from "../utils/reglasPassword";
import { Boton } from "./Boton";
import { BottomSheet } from "./BottomSheet";
import { Campo } from "./Campo";
import { MedidorPassword } from "./MedidorPassword";

// Bloque "Cuenta" del perfil: con qué cuenta estás, sincronizar, cambiar la
// contraseña, exportar tus datos, salir y borrar la cuenta.
export function SeccionCuenta() {
  const {
    usuario,
    sincronizando,
    ultimaSync,
    avisoSync,
    sincronizarAhora,
    salir,
    cambiarPassword,
    pedirCodigoPassword,
    crearPassword,
    pedirCodigoBorrar,
    borrarCuenta,
  } = useSesion();
  const router = useRouter();
  // Las cuentas de antes no traen el dato: todas tenían contraseña
  const tienePassword = usuario?.tienePassword !== false;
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
    // El aviso de una sincronización que salió (ej: datos muy grandes) llega
    // por avisoSync, también cuando la hizo la app sola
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
      {!tienePassword ? (
        <View style={styles.fila}>
          <Ionicons name="logo-google" size={14} color={colors.textSecondary} />
          <Text style={styles.estado}>Entras con Google</Text>
        </View>
      ) : null}
      <View style={styles.fila}>
        {sincronizando ? (
          <ActivityIndicator size="small" color={colors.textSecondary} />
        ) : (
          <Ionicons name="cloud-done-outline" size={16} color={colors.textSecondary} />
        )}
        <Text style={styles.estado}>{estado}</Text>
      </View>
      {aviso || avisoSync ? <Text style={styles.aviso}>{aviso ?? avisoSync}</Text> : null}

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
        <Text style={styles.botonTexto}>
          {tienePassword ? "Cambiar contraseña" : "Crear contraseña"}
        </Text>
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
      <TouchableOpacity
        style={styles.boton}
        onPress={() => router.push("/seguridad")}
        accessibilityRole="button"
      >
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.text} />
        <Text style={styles.botonTexto}>Privacidad y seguridad</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.boton} onPress={confirmarSalir} accessibilityRole="button">
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={[styles.botonTexto, { color: colors.danger }]}>Cerrar sesión</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.boton} onPress={confirmarBorrar} accessibilityRole="button">
        <Ionicons name="trash-outline" size={18} color={colors.danger} />
        <Text style={[styles.botonTexto, { color: colors.danger }]}>Borrar mi cuenta</Text>
      </TouchableOpacity>

      {tienePassword ? (
        <HojaPassword
          visible={hoja === "password"}
          usuario={usuario}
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
      ) : (
        <HojaCrearPassword
          visible={hoja === "password"}
          usuario={usuario}
          onClose={() => setHoja(null)}
          onPedirCodigo={pedirCodigoPassword}
          onGuardar={async (codigo, nueva) => {
            await crearPassword(codigo, nueva);
            setHoja(null);
            Alert.alert(
              "Contraseña creada",
              "Ahora puedes entrar con tu correo y contraseña, o con Google.",
            );
          }}
        />
      )}
      <HojaBorrar
        visible={hoja === "borrar"}
        conPassword={tienePassword}
        onClose={() => setHoja(null)}
        onPedirCodigo={pedirCodigoBorrar}
        onBorrar={borrarCuenta}
      />
    </View>
  );
}

// Formulario para cambiar la contraseña (pide la actual)
function HojaPassword({ visible, usuario, onClose, onGuardar }) {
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
    if (nueva === actual) return setError("La nueva tiene que ser distinta.");
    const problema = problemaPassword(nueva, usuario ?? {});
    if (problema) return setError(problema);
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
        placeholder="Una frase que solo tú sepas"
        value={nueva}
        onChangeText={setNueva}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <MedidorPassword password={nueva} contexto={usuario ?? {}} />
      {error ? <Text style={styles.errorTexto}>{error}</Text> : null}
      {enviando ? (
        <ActivityIndicator color={colors.text} style={styles.cargando} />
      ) : (
        <Boton titulo="Guardar" onPress={guardar} />
      )}
      <Boton titulo="Cancelar" variante="texto" onPress={cerrar} />
    </BottomSheet>
  );
}

// Cuenta de Google sin contraseña: se crea con un código que llega al correo
function HojaCrearPassword({ visible, usuario, onClose, onPedirCodigo, onGuardar }) {
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  function cerrar() {
    setEnviado(false);
    setCodigo("");
    setNueva("");
    setError(null);
    onClose();
  }

  async function correr(accion) {
    setError(null);
    setEnviando(true);
    try {
      await accion();
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  }

  function pedir() {
    correr(async () => {
      await onPedirCodigo();
      setEnviado(true);
    });
  }

  function guardar() {
    if (codigo.length !== 6) return setError("Escribe los 6 números del código.");
    const problema = problemaPassword(nueva, usuario ?? {});
    if (problema) return setError(problema);
    correr(async () => {
      await onGuardar(codigo, nueva);
      setEnviado(false);
      setCodigo("");
      setNueva("");
    });
  }

  return (
    <BottomSheet visible={visible} onClose={cerrar} titulo="Crear contraseña">
      <Text style={styles.advertencia}>
        {enviado
          ? `Te mandamos un código a ${usuario?.email}. Escríbelo junto a tu contraseña nueva.`
          : `Para crear una contraseña te mandamos un código a ${usuario?.email}.`}
      </Text>
      {enviado ? (
        <>
          <Campo
            label="Código"
            value={codigo}
            onChangeText={(v) => setCodigo(v.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
          />
          <Campo
            label="Contraseña nueva"
            placeholder="Una frase que solo tú sepas"
            value={nueva}
            onChangeText={setNueva}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <MedidorPassword password={nueva} contexto={usuario ?? {}} />
        </>
      ) : null}
      {error ? <Text style={styles.errorTexto}>{error}</Text> : null}
      {enviando ? (
        <ActivityIndicator color={colors.text} style={styles.cargando} />
      ) : (
        <Boton titulo={enviado ? "Guardar" : "Enviarme el código"} onPress={enviado ? guardar : pedir} />
      )}
      {enviado && !enviando ? <Boton titulo="Reenviar código" variante="texto" onPress={pedir} /> : null}
      <Boton titulo="Cancelar" variante="texto" onPress={cerrar} />
    </BottomSheet>
  );
}

// Último paso para borrar la cuenta: confirmar con la contraseña (o, si
// entras con Google y no tienes, con un código que llega al correo)
export function HojaBorrar({ visible, conPassword, onClose, onPedirCodigo, onBorrar }) {
  const [password, setPassword] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  function cerrar() {
    setPassword("");
    setCodigo("");
    setCodigoEnviado(false);
    setError(null);
    onClose();
  }

  async function pedirCodigo() {
    setError(null);
    setEnviando(true);
    try {
      await onPedirCodigo();
      setCodigoEnviado(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  }

  async function borrar() {
    setError(null);
    if (conPassword && !password) return setError("Escribe tu contraseña para confirmar.");
    if (!conPassword && codigo.length !== 6) return setError("Escribe los 6 números del código.");
    setEnviando(true);
    try {
      // Si sale bien, la sesión se cierra y esta pantalla desaparece
      await onBorrar(conPassword ? { password } : { codigo });
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={cerrar} titulo="Borrar cuenta">
      <Text style={styles.advertencia}>
        {conPassword
          ? "Escribe tu contraseña para confirmar. Todo se borra para siempre."
          : codigoEnviado
            ? "Escribe el código que te mandamos al correo. Todo se borra para siempre."
            : "Para confirmar te mandamos un código al correo. Todo se borra para siempre."}
      </Text>
      {conPassword ? (
        <Campo
          label="Contraseña"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          error={error}
        />
      ) : codigoEnviado ? (
        <Campo
          label="Código"
          value={codigo}
          onChangeText={(v) => setCodigo(v.replace(/\D/g, "").slice(0, 6))}
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={6}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          error={error}
        />
      ) : error ? (
        <Text style={styles.errorTexto}>{error}</Text>
      ) : null}
      {!conPassword && !codigoEnviado ? (
        enviando ? (
          <ActivityIndicator color={colors.text} style={styles.cargando} />
        ) : (
          <Boton titulo="Enviarme el código" onPress={pedirCodigo} />
        )
      ) : enviando ? (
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
  errorTexto: { color: colors.danger, fontSize: 13, marginBottom: 10 },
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
