import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../../constants/colors";
import { espacio, radio, tipo } from "../../constants/tema";
import { COLORES_EXTERNOS } from "../../storage/calendariosExternos";
import {
  conectarGoogle,
  desconectarGoogle,
  estadoGoogle,
  sincronizarTareasGoogle,
} from "../../sync/googleTareas";
import { BottomSheet } from "../BottomSheet";
import { Boton } from "../Boton";
import { Campo } from "../Campo";

// "hace 3 min", "hace 2 h", "hace 4 días"
function haceCuanto(ms) {
  if (!ms) return "nunca";
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "justo ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

const PASOS = [
  "En un computador abre calendar.google.com (la app del celular no tiene esta opción).",
  "Toca ⚙️ Configuración y, a la izquierda, en «Configuración de mis calendarios», elige tu calendario.",
  "Baja hasta «Integrar el calendario» y copia la «Dirección secreta en formato iCal» (termina en .ics).",
  "Pásala al celular (un chat contigo mismo, Keep...) y pégala aquí abajo.",
];

/**
 * Hoja para conectar calendarios de Google (por su link iCal secreto) y
 * administrarlos: ver cuándo se actualizaron, cambiar color, quitarlos.
 */
export function HojaCalendarios({ visible, onClose, externos }) {
  const { calendarios, actualizando, actualizar, agregar, editar, quitar } = externos;
  const [agregando, setAgregando] = useState(false);
  const [url, setUrl] = useState("");
  const [nombre, setNombre] = useState("");
  const [color, setColor] = useState(COLORES_EXTERNOS[0]);
  const [error, setError] = useState("");
  const [conectando, setConectando] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setAgregando(calendarios.length === 0);
    setUrl("");
    setNombre("");
    setColor(COLORES_EXTERNOS[calendarios.length % COLORES_EXTERNOS.length]);
    setError("");
    // Solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  async function conectar() {
    if (conectando) return;
    setConectando(true);
    setError("");
    try {
      const cal = await agregar({ url, nombre, color });
      setAgregando(false);
      setUrl("");
      setNombre("");
      Alert.alert(
        "¡Conectado!",
        cal.total
          ? `«${cal.nombre}» ya se ve en tu calendario.`
          : `«${cal.nombre}» quedó conectado, pero por ahora no tiene eventos próximos.`,
      );
    } catch (e) {
      setError(e.message || "No se pudo conectar");
    } finally {
      setConectando(false);
    }
  }

  function confirmarQuitar(c) {
    Alert.alert(
      "Quitar calendario",
      `¿Dejar de ver «${c.nombre}» aquí? En Google no se borra nada.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Quitar", style: "destructive", onPress: () => quitar(c.id) },
      ],
    );
  }

  // Tocar el punto de color pasa al siguiente color
  function siguienteColor(c) {
    const i = COLORES_EXTERNOS.indexOf(c.color);
    editar(c.id, { color: COLORES_EXTERNOS[(i + 1) % COLORES_EXTERNOS.length] });
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="Google Calendar" style={styles.hoja}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={styles.seccion}>Ver tu Google Calendar aquí</Text>
        <Text style={styles.ayuda}>
          Tus eventos de Google se ven en el calendario y en Hoy, junto a tus tareas y hábitos. Es
          solo para ver: para cambiarlos, edítalos en Google.
        </Text>

        {calendarios.map((c) => (
          <View key={c.id} style={styles.cal}>
            <TouchableOpacity
              onPress={() => siguienteColor(c)}
              style={styles.colorBtn}
              accessibilityRole="button"
              accessibilityLabel={`Cambiar el color de ${c.nombre}`}
            >
              <View style={[styles.punto, { backgroundColor: c.color }]} />
            </TouchableOpacity>
            <View style={styles.calInfo}>
              <Text style={styles.calNombre} numberOfLines={1}>
                {c.nombre}
              </Text>
              {c.error ? (
                <Text style={styles.calError} numberOfLines={3}>
                  {c.error}
                </Text>
              ) : (
                <Text style={styles.calDetalle}>
                  Actualizado {haceCuanto(c.actualizado)}
                  {Number.isFinite(c.total) ? ` · ${c.total} ${c.total === 1 ? "evento" : "eventos"}` : ""}
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={() => confirmarQuitar(c)}
              style={styles.iconoBtn}
              accessibilityRole="button"
              accessibilityLabel={`Quitar ${c.nombre}`}
            >
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))}

        {calendarios.length > 0 && (
          <TouchableOpacity
            style={styles.actualizar}
            onPress={() => actualizar().catch(() => {})}
            disabled={actualizando}
            accessibilityRole="button"
          >
            {actualizando ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : (
              <Ionicons name="refresh" size={16} color={colors.textSecondary} />
            )}
            <Text style={styles.actualizarTexto}>{actualizando ? "Actualizando…" : "Actualizar ahora"}</Text>
          </TouchableOpacity>
        )}

        {agregando ? (
          <View style={styles.form}>
            <Text style={styles.subtitulo}>Conectar un calendario</Text>
            {PASOS.map((p, i) => (
              <View key={i} style={styles.paso}>
                <Text style={styles.pasoNum}>{i + 1}</Text>
                <Text style={styles.pasoTexto}>{p}</Text>
              </View>
            ))}

            <Campo
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
              accessibilityLabel="Link iCal del calendario"
              value={url}
              onChangeText={(t) => {
                setUrl(t);
                if (error) setError("");
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.campoUrl}
            />
            <Campo
              placeholder="Nombre (opcional, ej: Universidad)"
              accessibilityLabel="Nombre del calendario"
              value={nombre}
              onChangeText={setNombre}
              error={error}
            />
            <View style={styles.colores} accessibilityLabel="Color">
              {COLORES_EXTERNOS.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setColor(c)}
                  style={[styles.colorOpcion, { backgroundColor: c }, color === c && styles.colorActivo]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: color === c }}
                  accessibilityLabel={`Color ${c}`}
                />
              ))}
            </View>

            <View style={styles.aviso}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.warning} />
              <Text style={styles.avisoTexto}>
                Ese link es como una llave: quien lo tenga ve tu calendario. Se guarda solo en este
                teléfono (no se sube a la nube) y se borra al cerrar sesión. Si se te filtra, en
                Google toca «Restablecer» y pega el nuevo.
                {Platform.OS === "web"
                  ? "\n\nEn la versión web Google no deja leerlo: conéctalo desde el celular."
                  : ""}
              </Text>
            </View>

            {conectando ? (
              <View style={styles.cargando}>
                <ActivityIndicator color={colors.text} />
                <Text style={styles.calDetalle}>Descargando tu calendario…</Text>
              </View>
            ) : (
              <Boton titulo="Conectar" onPress={conectar} />
            )}
            {calendarios.length > 0 && !conectando ? (
              <Boton titulo="Cancelar" variante="texto" onPress={() => setAgregando(false)} />
            ) : null}
          </View>
        ) : (
          <TouchableOpacity
            style={styles.agregar}
            onPress={() => setAgregando(true)}
            accessibilityRole="button"
          >
            <Ionicons name="add-circle-outline" size={20} color={colors.text} />
            <Text style={styles.agregarTexto}>Conectar otro calendario</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.nota}>
          Google actualiza ese link a su ritmo: un evento nuevo puede tardar un rato (a veces horas)
          en verse aquí.
        </Text>

        <TareasAGoogle visible={visible} />
      </ScrollView>
    </BottomSheet>
  );
}

// "Sincronizado hace 3 min" a partir de la fecha ISO del servidor
const desdeIso = (iso) => (iso ? haceCuanto(new Date(iso).getTime()) : "todavía no");

/**
 * Tareas → Google Calendar: conectar la cuenta (pantalla de permisos de
 * Google), ver el estado, sincronizar a mano y desconectar.
 */
function TareasAGoogle({ visible }) {
  const [estado, setEstado] = useState(null); // null = cargando
  const [falla, setFalla] = useState("");
  const [trabajando, setTrabajando] = useState(false);

  async function cargar() {
    try {
      setEstado(await estadoGoogle());
      setFalla("");
    } catch (e) {
      setEstado({ conectado: false });
      setFalla(e.message || "No se pudo revisar la conexión");
    }
  }

  useEffect(() => {
    if (visible) cargar();
  }, [visible]);

  async function hacer(accion) {
    if (trabajando) return;
    setTrabajando(true);
    setFalla("");
    try {
      await accion();
    } catch (e) {
      setFalla(e.message || "Algo falló");
    } finally {
      setTrabajando(false);
      cargar();
    }
  }

  const conectar = () =>
    hacer(async () => {
      const r = await conectarGoogle();
      if (r.conectado) {
        Alert.alert(
          "¡Listo!",
          r.creados
            ? `Se crearon ${r.creados} ${r.creados === 1 ? "tarea" : "tareas"} en tu calendario «MyBestVersion» de Google.`
            : "Desde ahora tus tareas con fecha se crean solas en el calendario «MyBestVersion» de Google.",
        );
      }
    });

  const sincronizar = () =>
    hacer(async () => {
      const r = await sincronizarTareasGoogle();
      if (r?.error) throw new Error(r.error);
    });

  function confirmarDesconectar() {
    Alert.alert(
      "Desconectar Google",
      "Tus tareas nuevas ya no se mandarán a Google. Lo que ya está en el calendario «MyBestVersion» se queda allá (puedes borrarlo en Google).",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Desconectar", style: "destructive", onPress: () => hacer(desconectarGoogle) },
      ],
    );
  }

  return (
    <View style={styles.bloqueTareas}>
      <Text style={styles.seccion}>Mandar mis tareas a Google</Text>
      {estado === null ? (
        <ActivityIndicator color={colors.textSecondary} style={styles.cargandoEstado} />
      ) : estado.conectado ? (
        <>
          <View style={styles.cal}>
            <Ionicons name="checkmark-circle" size={22} color={colors.success} />
            <View style={styles.calInfo}>
              <Text style={styles.calNombre} numberOfLines={1}>
                {estado.email || "Cuenta de Google conectada"}
              </Text>
              {estado.ultimoError ? (
                <Text style={styles.calError}>{estado.ultimoError}</Text>
              ) : (
                <Text style={styles.calDetalle}>Sincronizado {desdeIso(estado.sincronizadoEn)}</Text>
              )}
            </View>
          </View>
          <Text style={styles.ayuda}>
            Cada tarea con fecha se crea sola en el calendario «MyBestVersion» de tu Google: si la
            cambias se actualiza, al completarla queda con ✓ y si la borras se borra.
          </Text>
          <View style={styles.filaBotones}>
            <TouchableOpacity style={styles.actualizar} onPress={sincronizar} disabled={trabajando} accessibilityRole="button">
              {trabajando ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : (
                <Ionicons name="sync" size={16} color={colors.textSecondary} />
              )}
              <Text style={styles.actualizarTexto}>Sincronizar ahora</Text>
            </TouchableOpacity>
            {estado.ultimoError ? (
              <TouchableOpacity style={styles.actualizar} onPress={conectar} disabled={trabajando} accessibilityRole="button">
                <Ionicons name="key-outline" size={16} color={colors.warning} />
                <Text style={[styles.actualizarTexto, { color: colors.warning }]}>Volver a conectar</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.actualizar} onPress={confirmarDesconectar} disabled={trabajando} accessibilityRole="button">
              <Ionicons name="log-out-outline" size={16} color={colors.textMuted} />
              <Text style={[styles.actualizarTexto, { color: colors.textMuted }]}>Desconectar</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.ayuda}>
            Cada tarea con fecha que crees en MyBestVersion aparece sola en tu Google Calendar, en
            un calendario aparte llamado «MyBestVersion». La app solo puede tocar ese calendario:
            no ve ni cambia el resto.
          </Text>
          <View style={styles.aviso}>
            <Ionicons name="information-circle-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.avisoTexto}>
              Google te va a mostrar «Google no verificó esta app». Es normal: la app es tuya y no
              está publicada. Toca «Avanzada» → «Ir a MyBestVersion» y deja marcado el permiso del
              calendario.
              {Platform.OS === "web" ? "\n\nHazlo desde el celular: en la web no vuelve a la app." : ""}
            </Text>
          </View>
          {trabajando ? (
            <View style={styles.cargando}>
              <ActivityIndicator color={colors.text} />
              <Text style={styles.calDetalle}>Esperando a Google…</Text>
            </View>
          ) : (
            <Boton titulo="Conectar con Google" onPress={conectar} />
          )}
        </>
      )}
      {falla ? <Text style={styles.calError}>{falla}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hoja: { maxHeight: "90%" },
  ayuda: { color: colors.textSecondary, ...tipo.cuerpo, marginBottom: espacio.lg },
  cal: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    paddingVertical: espacio.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  colorBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  punto: { width: 16, height: 16, borderRadius: 8 },
  calInfo: { flex: 1 },
  calNombre: { color: colors.text, ...tipo.subtitulo },
  calDetalle: { color: colors.textSecondary, ...tipo.pie, marginTop: 2 },
  calError: { color: colors.warning, ...tipo.pie, marginTop: 2 },
  iconoBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  actualizar: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: espacio.xs,
    paddingVertical: espacio.sm,
    marginTop: espacio.xs,
    minHeight: 40,
  },
  actualizarTexto: { color: colors.textSecondary, ...tipo.cuerpo },
  form: { marginTop: espacio.md },
  subtitulo: { color: colors.text, ...tipo.subtitulo, marginBottom: espacio.sm },
  paso: { flexDirection: "row", gap: espacio.sm, marginBottom: espacio.sm },
  pasoNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.input,
    color: colors.text,
    textAlign: "center",
    lineHeight: 22,
    fontSize: 12,
    fontWeight: "700",
    overflow: "hidden",
  },
  pasoTexto: { flex: 1, color: colors.textSecondary, ...tipo.cuerpo },
  campoUrl: { marginTop: espacio.sm, fontSize: 13 },
  colores: { flexDirection: "row", gap: espacio.md, marginBottom: espacio.lg },
  colorOpcion: { width: 32, height: 32, borderRadius: 16 },
  colorActivo: { borderWidth: 3, borderColor: colors.text },
  aviso: {
    flexDirection: "row",
    gap: espacio.sm,
    backgroundColor: colors.input,
    borderRadius: radio.control,
    padding: espacio.md,
    marginBottom: espacio.lg,
  },
  avisoTexto: { flex: 1, color: colors.textSecondary, ...tipo.pie },
  cargando: { alignItems: "center", gap: espacio.sm, paddingVertical: espacio.md, marginBottom: espacio.md },
  agregar: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    paddingVertical: espacio.md,
    marginTop: espacio.sm,
    minHeight: 48,
  },
  agregarTexto: { color: colors.text, ...tipo.subtitulo },
  nota: { color: colors.textMuted, ...tipo.pie, marginTop: espacio.lg, marginBottom: espacio.sm },
  seccion: { ...tipo.etiqueta, color: colors.textSecondary, textTransform: "uppercase", marginBottom: espacio.sm },
  bloqueTareas: {
    marginTop: espacio.lg,
    paddingTop: espacio.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingBottom: espacio.md,
  },
  cargandoEstado: { marginVertical: espacio.md },
  filaBotones: { flexDirection: "row", flexWrap: "wrap", columnGap: espacio.lg },
});
