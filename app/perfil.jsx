import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { borrarFoto, guardarFoto } from "../src/armario/imagenes";
import { Avatar } from "../src/components/Avatar";
import { SeccionCuenta } from "../src/components/SeccionCuenta";
import { colors } from "../src/constants/colors.js";
import { usePerfil } from "../src/hooks/usePerfil";
import { usePlan } from "../src/hooks/usePlan";
import { useTareas } from "../src/hooks/useTareas";
import { habitosDeHoy } from "../src/storage/plan";
import { useSesion } from "../src/sync/sesion";
import { hoy } from "../src/utils/fechas";
import { tareasDeHoy } from "../src/utils/tareasProgramadas";

const VACIO = { nombre: "", telefono: "", foto: null };

export default function PerfilScreen() {
  const { perfil, guardar } = usePerfil();
  const { usuario } = useSesion();
  const { plan } = usePlan();
  const habitos = plan ? habitosDeHoy(plan) : [];
  const { tareas } = useTareas();
  const [editando, setEditando] = useState(false);
  const [guardandoFoto, setGuardandoFoto] = useState(false);
  const [form, setForm] = useState(VACIO);

  // Mientras editas, lo que llegue de la nube NO pisa lo que estás escribiendo
  useEffect(() => {
    if (!editando) setForm(perfil);
  }, [perfil, editando]);

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permiso requerido", "Necesitamos acceso a tu galería.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled) return;
    // La uri del selector es temporal (el sistema la borra): se copia a la
    // carpeta de la app para que la foto no desaparezca.
    setGuardandoFoto(true);
    try {
      const uri = await guardarFoto(result.assets[0].uri, "foto", "perfil");
      setForm((prev) => ({ ...prev, foto: uri }));
    } finally {
      setGuardandoFoto(false);
    }
  }

  async function handleGuardar() {
    await guardar({ ...form, nombre: form.nombre.trim() });
    // La foto anterior ya no se usa: se borra para no llenar el teléfono
    if (perfil.foto && perfil.foto !== form.foto) borrarFoto(perfil.foto, "perfil");
    setEditando(false);
  }

  function cancelarEdicion() {
    // Una foto elegida pero no guardada queda huérfana: se borra
    if (form.foto && form.foto !== perfil.foto) borrarFoto(form.foto, "perfil");
    setEditando(false);
  }

  const foto = editando ? form.foto : perfil.foto;
  const nombre = perfil.nombre || usuario?.nombre || "Tu nombre";

  const habitosHechosHoy = habitos.filter((h) => h.dias[hoy()]).length;
  const tareasPendientes = tareasDeHoy(tareas, hoy()).filter((t) => !t.completada).length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={styles.headerBox}>
        <TouchableOpacity
          onPress={editando ? pickImage : undefined}
          disabled={!editando || guardandoFoto}
          style={styles.avatarContainer}
          accessibilityRole={editando ? "button" : undefined}
          accessibilityLabel={editando ? "Cambiar foto de perfil" : undefined}
        >
          <Avatar foto={foto} nombre={nombre} tamano={100} />
          {editando && (
            <View style={styles.avatarOverlay}>
              {guardandoFoto ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="camera-outline" size={18} color="#fff" />
              )}
            </View>
          )}
        </TouchableOpacity>
        {editando && foto ? (
          <TouchableOpacity
            onPress={() => setForm((prev) => ({ ...prev, foto: null }))}
            accessibilityRole="button"
          >
            <Text style={styles.quitarFoto}>Quitar foto</Text>
          </TouchableOpacity>
        ) : null}

        {!editando && (
          <>
            <Text style={styles.nombreDisplay}>{nombre}</Text>
            {usuario?.email ? (
              <Text style={styles.emailDisplay}>{usuario.email}</Text>
            ) : null}
          </>
        )}
      </View>

      {/* Stats */}
      {!editando && (
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNum}>{habitos.length}</Text>
            <Text style={styles.statLabel}>Hábitos activos</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCard}>
            <Text style={[styles.statNum, { color: colors.success }]}>
              {habitosHechosHoy}/{habitos.length}
            </Text>
            <Text style={styles.statLabel}>Hábitos hoy</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCard}>
            <Text
              style={[
                styles.statNum,
                tareasPendientes > 0 && { color: colors.warning },
              ]}
            >
              {tareasPendientes}
            </Text>
            <Text style={styles.statLabel}>Tareas pendientes</Text>
          </View>
        </View>
      )}

      {/* Campos */}
      <View style={styles.seccionBox}>
        <Text style={styles.seccionTitulo}>Información personal</Text>

        <View style={styles.campo}>
          <Ionicons
            name="person-outline"
            size={18}
            color={colors.textSecondary}
            style={styles.campoIcon}
          />
          <View style={styles.campoContent}>
            <Text style={styles.campoLabel}>Nombre</Text>
            {editando ? (
              <TextInput
                style={styles.input}
                value={form.nombre}
                onChangeText={(v) =>
                  setForm((prev) => ({ ...prev, nombre: v }))
                }
                placeholder="Tu nombre"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
              />
            ) : (
              <Text style={styles.campoValor}>{perfil.nombre || "—"}</Text>
            )}
          </View>
        </View>

        <View style={styles.separator} />

        <View style={styles.campo}>
          <Ionicons
            name="call-outline"
            size={18}
            color={colors.textSecondary}
            style={styles.campoIcon}
          />
          <View style={styles.campoContent}>
            <Text style={styles.campoLabel}>Teléfono</Text>
            {editando ? (
              <TextInput
                style={styles.input}
                value={form.telefono}
                onChangeText={(v) =>
                  setForm((prev) => ({ ...prev, telefono: v }))
                }
                placeholder="+57 300 000 0000"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
              />
            ) : (
              <Text style={styles.campoValor}>{perfil.telefono || "—"}</Text>
            )}
          </View>
        </View>
      </View>

      {/* Botones */}
      {editando ? (
        <View style={styles.botonesRow}>
          <TouchableOpacity
            style={styles.botonSecundario}
            onPress={cancelarEdicion}
            accessibilityRole="button"
          >
            <Text style={styles.botonSecundarioText}>Cancelar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.boton}
            onPress={handleGuardar}
            disabled={guardandoFoto}
            accessibilityRole="button"
          >
            <Text style={styles.botonText}>Guardar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.botonEditar}
          onPress={() => setEditando(true)}
          accessibilityRole="button"
        >
          <Ionicons name="pencil-outline" size={18} color={colors.background} />
          <Text style={styles.botonText}>Editar perfil</Text>
        </TouchableOpacity>
      )}

      {editando ? null : <SeccionCuenta />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },

  headerBox: { alignItems: "center", marginBottom: 20, marginTop: 8 },
  avatarContainer: { position: "relative", marginBottom: 14 },
  avatarOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderBottomLeftRadius: 50,
    borderBottomRightRadius: 50,
    padding: 8,
    alignItems: "center",
  },
  nombreDisplay: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 4,
  },
  emailDisplay: { fontSize: 13, color: colors.textSecondary },
  quitarFoto: {
    color: colors.danger,
    fontSize: 13,
    marginBottom: 6,
    padding: 6,
  },

  statsRow: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    alignItems: "center",
  },
  statCard: { flex: 1, alignItems: "center" },
  statNum: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 4,
  },
  statLabel: { fontSize: 12, color: colors.textSecondary },
  statDivider: { width: 1, height: 36, backgroundColor: colors.border },

  seccionBox: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  seccionTitulo: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  campo: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  campoIcon: { marginTop: 2 },
  campoContent: { flex: 1 },
  campoLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  campoValor: { fontSize: 15, color: colors.text },
  input: {
    backgroundColor: colors.input,
    color: colors.text,
    borderRadius: 8,
    padding: 10,
    fontSize: 15,
  },
  separator: {
    height: 0.5,
    backgroundColor: colors.border,
    marginVertical: 14,
  },

  botonesRow: { flexDirection: "row", gap: 12 },
  botonSecundario: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  botonSecundarioText: { color: colors.text, fontWeight: "600", fontSize: 15 },
  boton: {
    flex: 1,
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  botonEditar: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  botonText: { color: colors.background, fontWeight: "600", fontSize: 15 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
