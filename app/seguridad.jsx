import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../src/constants/colors";
import { espacio, radio, tipo } from "../src/constants/tema";
import { exportarDatos } from "../src/sync/exportar";
import { useSesion } from "../src/sync/sesion";
import { abrirPolitica, escribirConsulta } from "../src/utils/abrirPolitica";
import { EVENTOS_CUENTA, POLITICA_VERSION } from "../src/utils/legal.js";

// Privacidad y seguridad (ruta /seguridad: /privacidad ya es la política en
// public/privacidad.html y en web se pisarían): los derechos del titular (art. 8 Ley 1581) en un
// solo lugar. Conocer (exportar), actualizar y rectificar (Perfil), prueba de
// la autorización (fechas), revocar (datos sensibles), suprimir (borrar
// cuenta), consultas y reclamos (correo) y la queja ante la SIC. Más la
// seguridad de la cuenta: actividad reciente y cerrar las otras sesiones.

function fecha(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SeguridadScreen() {
  const router = useRouter();
  const { legal, refrescarLegal, cambiarSensibles, cerrarOtrasSesiones } = useSesion();
  const [cargando, setCargando] = useState(true);
  const [sinConexion, setSinConexion] = useState(false);
  const [ocupado, setOcupado] = useState(null); // "sensibles" | "sesiones" | "exportar"

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      setCargando(true);
      refrescarLegal().then((r) => {
        if (!vivo) return;
        setSinConexion(!r);
        setCargando(false);
      });
      return () => {
        vivo = false;
      };
    }, [refrescarLegal]),
  );

  async function correr(cual, accion) {
    setOcupado(cual);
    try {
      await accion();
    } catch (e) {
      Alert.alert("No se pudo", e.message);
    } finally {
      setOcupado(null);
    }
  }

  function alternarSensibles(si) {
    if (si) {
      Alert.alert(
        "Autorizar datos sensibles",
        "Tus comidas, peso, agua, ayuno y el ánimo de tu diario se sincronizarán con tu cuenta, y podrás usar la IA de comidas y de cortes (la foto se envía a Google Gemini y no se guarda). Puedes retirarla cuando quieras.",
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Autorizo", onPress: () => correr("sensibles", () => cambiarSensibles(true)) },
        ],
      );
    } else {
      Alert.alert(
        "Retirar autorización",
        "Se borran de la nube tus comidas y tu diario, y dejan de sincronizarse. En este teléfono se quedan tal cual. La IA de comidas y cortes se desactiva.",
        [
          { text: "Cancelar", style: "cancel" },
          {
            text: "Retirar y borrar de la nube",
            style: "destructive",
            onPress: () => correr("sensibles", () => cambiarSensibles(false)),
          },
        ],
      );
    }
  }

  function confirmarCerrarSesiones() {
    Alert.alert(
      "Cerrar las otras sesiones",
      "Todos tus otros dispositivos tendrán que volver a iniciar sesión. Este sigue adentro. Úsalo si perdiste un celular o viste un inicio de sesión que no fue tuyo (y cambia tu contraseña).",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Cerrar las otras",
          style: "destructive",
          onPress: () =>
            correr("sesiones", async () => {
              await cerrarOtrasSesiones();
              Alert.alert("Listo", "Cerramos la sesión en tus otros dispositivos.");
            }),
        },
      ],
    );
  }

  const tratamiento = legal?.autorizaciones?.tratamiento;
  const sensibles = legal?.autorizaciones?.sensibles;
  const eventos = legal?.eventos ?? [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {sinConexion && !cargando ? (
        <View style={styles.aviso}>
          <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
          <Text style={styles.avisoTexto}>Sin conexión: mostramos lo último que sabemos.</Text>
        </View>
      ) : null}

      {/* ─── Autorizaciones ─── */}
      <Text style={styles.grupoTitulo}>Tus autorizaciones</Text>
      <View style={styles.caja}>
        <View style={styles.fila}>
          <Ionicons name="document-text-outline" size={22} color={colors.text} />
          <View style={styles.info}>
            <Text style={styles.titulo}>Tratamiento de datos</Text>
            <Text style={styles.sub}>
              {tratamiento?.otorgada
                ? `Aceptada el ${fecha(tratamiento.fecha)} · política ${tratamiento.version}`
                : cargando
                  ? "Cargando…"
                  : "Sin aceptar"}
            </Text>
          </View>
        </View>
        <View style={[styles.fila, styles.separada]}>
          <Ionicons name="heart-half-outline" size={22} color={colors.text} />
          <View style={styles.info}>
            <Text style={styles.titulo}>Datos sensibles (opcional)</Text>
            <Text style={styles.sub}>
              Salud (comidas, peso, agua, ayuno), ánimo del diario y fotos de tu cara para la IA.
              {sensibles?.fecha
                ? `\n${sensibles.otorgada ? "Autorizados" : "Sin autorizar"} desde el ${fecha(sensibles.fecha)}`
                : ""}
            </Text>
          </View>
          {ocupado === "sensibles" ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Switch
              value={!!legal?.sensibles}
              onValueChange={alternarSensibles}
              disabled={cargando || sinConexion}
              trackColor={{ true: colors.accent }}
              accessibilityLabel="Autorizar datos sensibles"
            />
          )}
        </View>
        <Fila
          icono="reader-outline"
          titulo="Leer la política completa"
          sub={`Versión vigente: ${POLITICA_VERSION}`}
          onPress={() => abrirPolitica()}
        />
      </View>

      {/* ─── Seguridad de la cuenta ─── */}
      <Text style={styles.grupoTitulo}>Seguridad de la cuenta</Text>
      <View style={styles.caja}>
        <Fila
          icono="phone-portrait-outline"
          titulo="Cerrar sesión en los otros dispositivos"
          sub="Si perdiste un celular o viste un acceso raro"
          onPress={confirmarCerrarSesiones}
          cargando={ocupado === "sesiones"}
          peligro
          primera
        />
        <Fila
          icono="key-outline"
          titulo="Contraseña y bloqueo con huella"
          sub="En Perfil → Cuenta"
          onPress={() => router.push("/perfil")}
        />
        <View style={[styles.actividad, styles.separada]}>
          <Text style={styles.titulo}>Actividad reciente</Text>
          <Text style={styles.sub}>
            Si ves algo que no hiciste, cierra las otras sesiones y cambia tu contraseña.
          </Text>
          {cargando && eventos.length === 0 ? (
            <ActivityIndicator color={colors.textSecondary} style={{ marginTop: espacio.md }} />
          ) : eventos.length === 0 ? (
            <Text style={[styles.sub, { marginTop: espacio.sm }]}>Sin actividad registrada aún.</Text>
          ) : (
            eventos.map((e, i) => (
              <View key={`${e.fecha}-${i}`} style={styles.evento}>
                <Text style={styles.eventoTipo}>{EVENTOS_CUENTA[e.tipo] ?? e.tipo}</Text>
                <Text style={styles.eventoDetalle}>
                  {fecha(e.fecha)}
                  {e.red ? ` · red ${e.red}` : ""}
                </Text>
              </View>
            ))
          )}
        </View>
      </View>

      {/* ─── Derechos ─── */}
      <Text style={styles.grupoTitulo}>Tus derechos (Ley 1581 de 2012)</Text>
      <View style={styles.caja}>
        <Fila
          icono="download-outline"
          titulo="Conocer: exportar mis datos"
          sub="Un archivo con todo lo que guardas en la app"
          cargando={ocupado === "exportar"}
          onPress={() => correr("exportar", exportarDatos)}
          primera
        />
        <Fila
          icono="create-outline"
          titulo="Actualizar o rectificar"
          sub="Tu nombre, correo y teléfono en Perfil; lo demás, en cada pantalla"
          onPress={() => router.push("/perfil")}
        />
        <Fila
          icono="mail-outline"
          titulo="Hacer una consulta o un reclamo"
          sub="Consultas: respuesta en máx. 10 días hábiles. Reclamos: máx. 15 días hábiles"
          onPress={() => escribirConsulta()}
        />
        <Fila
          icono="trash-outline"
          titulo="Suprimir: borrar mi cuenta"
          sub="Borra la cuenta y todos sus datos de la nube. En Perfil → Cuenta"
          onPress={() => router.push("/perfil")}
          peligro
        />
        <Fila
          icono="business-outline"
          titulo="Queja ante la SIC"
          sub="Si no te respondimos o no estás de acuerdo, la Superintendencia de Industria y Comercio protege tus datos"
          onPress={() => Linking.openURL("https://www.sic.gov.co")}
        />
      </View>
      <Text style={styles.pie}>
        Tus datos viajan cifrados (HTTPS), las contraseñas se guardan con un hash irreversible y la
        sesión vive en el almacén cifrado del teléfono. Detalles en la política, sección «Seguridad».
      </Text>
    </ScrollView>
  );
}

function Fila({ icono, titulo, sub, onPress, cargando, peligro, primera }) {
  const color = peligro ? colors.danger : colors.text;
  return (
    <TouchableOpacity
      style={[styles.fila, !primera && styles.separada]}
      onPress={onPress}
      disabled={cargando}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${sub}`}
    >
      {cargando ? (
        <ActivityIndicator color={color} />
      ) : (
        <Ionicons name={icono} size={22} color={color} />
      )}
      <View style={styles.info}>
        <Text style={[styles.titulo, { color }]}>{titulo}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: espacio.lg, paddingBottom: 40 },
  aviso: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    marginBottom: espacio.md,
  },
  avisoTexto: { ...tipo.pie, color: colors.warning },
  grupoTitulo: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginBottom: espacio.sm,
    marginLeft: espacio.xs,
  },
  caja: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    overflow: "hidden",
    marginBottom: espacio.xl,
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    minHeight: 64,
  },
  separada: { borderTopWidth: 1, borderTopColor: colors.border },
  info: { flex: 1 },
  titulo: { ...tipo.subtitulo, color: colors.text },
  sub: { ...tipo.pie, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },
  actividad: { padding: 14 },
  evento: { paddingVertical: espacio.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  eventoTipo: { ...tipo.cuerpo, color: colors.text },
  eventoDetalle: { ...tipo.pie, color: colors.textMuted, marginTop: 2 },
  pie: { ...tipo.pie, color: colors.textMuted, lineHeight: 17, marginHorizontal: espacio.xs },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
