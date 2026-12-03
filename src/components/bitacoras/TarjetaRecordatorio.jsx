import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../../constants/colors";
import { pedirPermisos } from "../../storage/notificaciones";
import {
  AJUSTES_DEFECTO,
  getAjustesRecordatorio,
  guardarAjustesRecordatorio,
} from "../../storage/recordatorioBitacora";

function horaBonita(hora, minuto) {
  return new Date(2000, 0, 1, hora, minuto).toLocaleTimeString("es-CO", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Interruptor del recordatorio nocturno + hora. Al activarlo pide permiso de
 * notificaciones; si no lo dan, se queda apagado y se explica por qué.
 */
export function TarjetaRecordatorio() {
  const [ajustes, setAjustes] = useState(AJUSTES_DEFECTO);
  const [verReloj, setVerReloj] = useState(false);

  useEffect(() => {
    getAjustesRecordatorio().then(setAjustes);
  }, []);

  // En web no hay notificaciones locales: no se muestra
  if (Platform.OS === "web") return null;

  async function guardar(cambios) {
    const nuevos = { ...ajustes, ...cambios };
    setAjustes(nuevos); // se ve al instante; se guarda detrás
    try {
      await guardarAjustesRecordatorio(nuevos);
    } catch (e) {
      console.log("Error guardando recordatorio:", e);
    }
  }

  async function alternar(activo) {
    if (activo && !(await pedirPermisos())) {
      Alert.alert(
        "Sin permiso de notificaciones",
        "Para recordarte escribir necesito poder enviarte notificaciones. Actívalas para My Best Version en los ajustes del celular.",
      );
      return;
    }
    guardar({ activo });
  }

  return (
    <View style={styles.card}>
      <View style={styles.fila}>
        <View style={styles.icono}>
          <Ionicons
            name={ajustes.activo ? "notifications" : "notifications-off-outline"}
            size={18}
            color={ajustes.activo ? colors.accent : colors.textMuted}
          />
        </View>
        <View style={styles.info}>
          <Text style={styles.titulo}>Recordatorio nocturno</Text>
          <Text style={styles.sub}>
            {ajustes.activo
              ? "Te aviso si ese día todavía no escribiste"
              : "Un aviso suave para cerrar el día escribiendo"}
          </Text>
        </View>
        <Switch
          value={ajustes.activo}
          onValueChange={alternar}
          trackColor={{ false: colors.input, true: colors.accent }}
          thumbColor={colors.text}
          accessibilityLabel="Recordatorio nocturno"
        />
      </View>

      {ajustes.activo ? (
        <TouchableOpacity
          style={styles.hora}
          onPress={() => setVerReloj((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={`Hora del recordatorio: ${horaBonita(ajustes.hora, ajustes.minuto)}. Cambiar`}
        >
          <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.horaTexto}>
            Todas las noches a las {horaBonita(ajustes.hora, ajustes.minuto)}
          </Text>
          <Text style={styles.cambiar}>Cambiar</Text>
        </TouchableOpacity>
      ) : null}

      {verReloj && ajustes.activo ? (
        <DateTimePicker
          value={new Date(2000, 0, 1, ajustes.hora, ajustes.minuto)}
          mode="time"
          is24Hour={false}
          display="spinner"
          themeVariant="dark"
          onChange={(event, fecha) => {
            // Android cierra su diálogo solo; en iOS el spinner queda en
            // línea hasta tocar otra vez la hora.
            if (Platform.OS !== "ios") setVerReloj(false);
            if (event.type === "set" && fecha) {
              guardar({ hora: fecha.getHours(), minuto: fecha.getMinutes() });
            }
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  fila: { flexDirection: "row", alignItems: "center", gap: 12 },
  icono: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1 },
  titulo: { color: colors.text, fontSize: 14, fontWeight: "600" },
  sub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  hora: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.input,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  horaTexto: { flex: 1, color: colors.text, fontSize: 13 },
  cambiar: { color: colors.accent, fontSize: 13, fontWeight: "600" },
});
