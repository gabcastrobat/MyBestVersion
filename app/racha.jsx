import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../src/constants/colors.js";
import { espacio, radio, tipo } from "../src/constants/tema";
import { useRacha } from "../src/hooks/useRacha";
import { fraseRacha, HITOS, siguienteHito, textoDias } from "../src/racha/calculo";
import { pedirPermisos } from "../src/storage/notificaciones";
import {
  AJUSTES_DEFECTO,
  getAjustesRacha,
  guardarAjustesRacha,
} from "../src/storage/recordatoriosRacha";
import { diaSemana, hoy } from "../src/utils/fechas";
import { pedirWidget, widgetsDisponibles } from "../src/widgets/actualizar";
import { WIDGETS } from "../src/widgets/nombres";

const LETRAS = ["D", "L", "M", "M", "J", "V", "S"];

function horaBonita({ hora, minuto }) {
  return new Date(2000, 0, 1, hora, minuto).toLocaleTimeString("es-CO", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function RachaScreen() {
  const { estado } = useRacha();

  if (!estado) {
    return (
      <View style={[styles.container, styles.centrado]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Encabezado estado={estado} />
      <Ultimas4Semanas mes={estado.mes} />

      <Text style={styles.seccion}>¿Qué suma a la racha?</Text>
      <Text style={styles.explica}>
        Marcar un hábito (aunque sea la versión mínima), completar una tarea,
        terminar un entreno o un bloque de enfoque. Con una sola cosa al día
        basta. Hoy no rompe la racha hasta medianoche.
      </Text>

      {Platform.OS !== "web" ? <Recordatorios /> : null}
      {Platform.OS === "android" ? <Widgets /> : null}
      {Platform.OS === "ios" ? (
        <>
          <Text style={styles.seccion}>Widgets</Text>
          <Text style={styles.explica}>
            Por ahora los widgets son solo para Android.
          </Text>
        </>
      ) : null}
    </ScrollView>
  );
}

function Encabezado({ estado }) {
  const { racha } = estado;
  const hito = siguienteHito(racha.actual);
  // Avance hacia el siguiente hito, desde el hito anterior
  const anterior = [...HITOS].reverse().find((h) => h <= racha.actual) ?? 0;
  const pct = hito ? (racha.actual - anterior) / (hito - anterior) : 1;

  return (
    <View style={styles.hero}>
      <Ionicons
        name="flame"
        size={56}
        color={racha.hoyHecho ? colors.warning : colors.textMuted}
      />
      <Text style={[styles.heroNumero, racha.hoyHecho && { color: colors.warning }]}>
        {racha.actual}
      </Text>
      <Text style={styles.heroSub}>
        {racha.actual === 1 ? "día seguido" : "días seguidos"}
      </Text>
      <Text style={[styles.heroFrase, racha.enPeligro && { color: colors.warning }]}>
        {fraseRacha(racha)}
      </Text>

      <View style={styles.datos}>
        <Dato valor={racha.mejor} etiqueta="mejor racha" />
        <Dato valor={`${estado.hechos}/${estado.total}`} etiqueta="hecho hoy" />
        <Dato valor={hito ?? "🏆"} etiqueta="próximo hito" />
      </View>

      {hito ? (
        <View style={styles.hitoBox}>
          <View
            style={styles.hitoBarra}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`Faltan ${textoDias(hito - racha.actual)} para ${hito}`}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
          >
            <View style={[styles.hitoRelleno, { width: `${pct * 100}%` }]} />
          </View>
          <Text style={styles.hitoTexto}>
            {racha.actual} / {hito}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Dato({ valor, etiqueta }) {
  return (
    <View style={styles.dato}>
      <Text style={styles.datoValor}>{valor}</Text>
      <Text style={styles.datoEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

// 4 filas de 7: los últimos 28 días, hoy abajo a la derecha
function Ultimas4Semanas({ mes }) {
  const hoyStr = hoy();
  const filas = [0, 1, 2, 3].map((i) => mes.slice(i * 7, i * 7 + 7));
  const activos = mes.filter((d) => d.activo).length;
  return (
    <View style={styles.card}>
      <View style={styles.cardCabecera}>
        <Text style={styles.cardTitulo}>Últimas 4 semanas</Text>
        <Text style={styles.cardDato}>
          {activos} de 28 días
        </Text>
      </View>
      <View style={styles.fila}>
        {filas[0].map((d) => (
          <Text key={d.fecha} style={styles.letra}>
            {LETRAS[diaSemana(d.fecha)]}
          </Text>
        ))}
      </View>
      {filas.map((fila, i) => (
        <View key={i} style={styles.fila}>
          {fila.map((d) => (
            <View
              key={d.fecha}
              style={[
                styles.celda,
                d.activo && styles.celdaActiva,
                d.fecha === hoyStr && styles.celdaHoy,
              ]}
              accessibilityLabel={`${d.fecha}: ${d.activo ? "sumaste" : "sin avance"}`}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// ─── Recordatorios ───────────────────────────────────────────────────────────

function Recordatorios() {
  const [ajustes, setAjustes] = useState(AJUSTES_DEFECTO);

  useEffect(() => {
    getAjustesRacha().then(setAjustes);
  }, []);

  async function guardar(cual, cambios) {
    const nuevos = { ...ajustes, [cual]: { ...ajustes[cual], ...cambios } };
    setAjustes(nuevos); // se ve al instante; se guarda detrás
    try {
      setAjustes(await guardarAjustesRacha(nuevos));
    } catch (e) {
      console.log("Error guardando recordatorios de racha:", e);
    }
  }

  async function alternar(cual, activo) {
    if (activo && !(await pedirPermisos())) {
      Alert.alert(
        "Sin permiso de notificaciones",
        "Para recordarte tus objetivos necesito poder enviarte notificaciones. Actívalas para My Best Version en los ajustes del celular.",
      );
      return;
    }
    guardar(cual, { activo });
  }

  return (
    <>
      <Text style={styles.seccion}>Recordatorios</Text>
      <Aviso
        icono="flame-outline"
        titulo="Racha en peligro"
        sub={
          ajustes.noche.activo
            ? "Si a esa hora no has sumado nada, te aviso qué te falta"
            : "Un aviso por la noche para no perder tu racha"
        }
        ajuste={ajustes.noche}
        texto="Todas las noches a las"
        onAlternar={(v) => alternar("noche", v)}
        onHora={(h) => guardar("noche", h)}
      />
      <Aviso
        icono="sunny-outline"
        titulo="Objetivos del día"
        sub={
          ajustes.manana.activo
            ? "Te digo cuántos hábitos te tocan ese día"
            : "Un aviso por la mañana para arrancar con foco"
        }
        ajuste={ajustes.manana}
        texto="Todas las mañanas a las"
        onAlternar={(v) => alternar("manana", v)}
        onHora={(h) => guardar("manana", h)}
      />
    </>
  );
}

function Aviso({ icono, titulo, sub, ajuste, texto, onAlternar, onHora }) {
  const [verReloj, setVerReloj] = useState(false);
  return (
    <View style={styles.card}>
      <View style={styles.avisoFila}>
        <View style={styles.avisoIcono}>
          <Ionicons
            name={icono}
            size={18}
            color={ajuste.activo ? colors.warning : colors.textMuted}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.avisoTitulo}>{titulo}</Text>
          <Text style={styles.avisoSub}>{sub}</Text>
        </View>
        <Switch
          value={ajuste.activo}
          onValueChange={onAlternar}
          trackColor={{ false: colors.input, true: colors.warning }}
          thumbColor={colors.text}
          accessibilityLabel={titulo}
        />
      </View>

      {ajuste.activo ? (
        <TouchableOpacity
          style={styles.hora}
          onPress={() => setVerReloj((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={`Hora de ${titulo}: ${horaBonita(ajuste)}. Cambiar`}
        >
          <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.horaTexto}>
            {texto} {horaBonita(ajuste)}
          </Text>
          <Text style={styles.cambiar}>Cambiar</Text>
        </TouchableOpacity>
      ) : null}

      {verReloj && ajuste.activo ? (
        <DateTimePicker
          value={new Date(2000, 0, 1, ajuste.hora, ajuste.minuto)}
          mode="time"
          is24Hour={false}
          display="spinner"
          themeVariant="dark"
          onChange={(event, fecha) => {
            // Android cierra su diálogo solo; en iOS el spinner queda en
            // línea hasta tocar otra vez la hora.
            if (Platform.OS !== "ios") setVerReloj(false);
            if (event.type === "set" && fecha) {
              onHora({ hora: fecha.getHours(), minuto: fecha.getMinutes() });
            }
          }}
        />
      ) : null}
    </View>
  );
}

// ─── Widgets (Android) ───────────────────────────────────────────────────────

const OPCIONES_WIDGET = [
  {
    nombre: WIDGETS.racha,
    icono: "flame",
    titulo: "Racha",
    sub: "Chico (2×2): tus días seguidos y la semana",
  },
  {
    nombre: WIDGETS.hoy,
    icono: "today",
    titulo: "Hoy",
    sub: "Mediano (4×2): racha, avance del día y lo que te falta",
  },
];

function Widgets() {
  const disponibles = widgetsDisponibles();

  async function agregar(nombre) {
    const ok = await pedirWidget(nombre);
    if (!ok) {
      Alert.alert(
        "Agrégalo a mano",
        "Mantén presionado un espacio vacío de tu pantalla de inicio → Widgets → busca MyBestVersion y arrastra el que quieras.",
      );
    }
  }

  return (
    <>
      <Text style={styles.seccion}>Widgets</Text>
      {!disponibles ? (
        <Text style={styles.explica}>
          Esta versión instalada todavía no trae widgets. Instala el APK nuevo
          y aparecen aquí.
        </Text>
      ) : (
        <>
          {OPCIONES_WIDGET.map((w) => (
            <TouchableOpacity
              key={w.nombre}
              style={[styles.card, styles.avisoFila]}
              onPress={() => agregar(w.nombre)}
              accessibilityRole="button"
              accessibilityLabel={`Agregar widget ${w.titulo} a la pantalla de inicio`}
            >
              <View style={styles.avisoIcono}>
                <Ionicons name={w.icono} size={18} color={colors.warning} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.avisoTitulo}>{w.titulo}</Text>
                <Text style={styles.avisoSub}>{w.sub}</Text>
              </View>
              <Ionicons name="add-circle-outline" size={22} color={colors.accent} />
            </TouchableOpacity>
          ))}
          <Text style={styles.explica}>
            Se actualizan solos cuando marcas algo. Si tienes el bloqueo con
            huella activo, el widget Hoy no muestra los nombres de lo pendiente.
          </Text>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centrado: { justifyContent: "center" },
  content: { padding: espacio.lg, paddingBottom: 40 },

  hero: { alignItems: "center", marginBottom: espacio.lg },
  heroNumero: { fontSize: 56, fontWeight: "800", color: colors.text, marginTop: -4 },
  heroSub: { ...tipo.subtitulo, color: colors.textSecondary, marginTop: -4 },
  heroFrase: { ...tipo.cuerpo, color: colors.text, marginTop: espacio.sm, textAlign: "center" },

  datos: { flexDirection: "row", gap: espacio.sm, marginTop: espacio.lg, alignSelf: "stretch" },
  dato: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    alignItems: "center",
  },
  datoValor: { fontSize: 20, fontWeight: "700", color: colors.text },
  datoEtiqueta: { ...tipo.pie, color: colors.textSecondary, marginTop: 2 },

  hitoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    alignSelf: "stretch",
    marginTop: espacio.md,
  },
  hitoBarra: {
    flex: 1,
    height: 6,
    backgroundColor: colors.input,
    borderRadius: 3,
    overflow: "hidden",
  },
  hitoRelleno: { height: "100%", backgroundColor: colors.warning, borderRadius: 3 },
  hitoTexto: { ...tipo.pie, color: colors.textSecondary },

  card: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: 14,
    marginBottom: espacio.md,
    gap: espacio.md,
  },
  cardCabecera: { flexDirection: "row", justifyContent: "space-between" },
  cardTitulo: { ...tipo.subtitulo, color: colors.text },
  cardDato: { ...tipo.pie, color: colors.textSecondary },
  fila: { flexDirection: "row", justifyContent: "space-between", marginTop: -4 },
  letra: { width: 32, textAlign: "center", fontSize: 10, color: colors.textMuted },
  celda: {
    width: 32,
    height: 32,
    borderRadius: radio.chico,
    backgroundColor: colors.input,
  },
  celdaActiva: { backgroundColor: colors.warning },
  celdaHoy: { borderWidth: 2, borderColor: colors.text },

  seccion: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginTop: espacio.lg,
    marginBottom: espacio.sm,
  },
  explica: { ...tipo.cuerpo, color: colors.textSecondary, lineHeight: 20, marginBottom: espacio.sm },

  avisoFila: { flexDirection: "row", alignItems: "center", gap: espacio.md },
  avisoIcono: {
    width: 36,
    height: 36,
    borderRadius: radio.control,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  avisoTitulo: { color: colors.text, fontSize: 14, fontWeight: "600" },
  avisoSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  hora: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    backgroundColor: colors.input,
    borderRadius: radio.control,
    paddingHorizontal: espacio.md,
    minHeight: 44,
  },
  horaTexto: { flex: 1, color: colors.text, fontSize: 13 },
  cambiar: { color: colors.accent, fontSize: 13, fontWeight: "600" },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
