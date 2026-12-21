import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "../src/components/Avatar";
import { Boton } from "../src/components/Boton";
import { TarjetaAgenda } from "../src/components/calendario/TarjetaAgenda";
import { EstadoVacio } from "../src/components/EstadoVacio";
import { FilaMarcable } from "../src/components/FilaMarcable";
import { TarjetaJefe } from "../src/components/juego/TarjetaJefe";
import { TarjetaPersonaje } from "../src/components/juego/TarjetaPersonaje";
import { TarjetaHabito } from "../src/components/TarjetaHabito";
import { TarjetaRacha } from "../src/components/TarjetaRacha";
import { colors } from "../src/constants/colors.js";
import { espacio, radio, tipo } from "../src/constants/tema";
import { useCalendariosExternos } from "../src/hooks/useCalendariosExternos";
import { useComida } from "../src/hooks/useComida";
import { useGastos } from "../src/hooks/useGastos";
import { useListas } from "../src/hooks/useListas";
import { useMiDia } from "../src/hooks/useMiDia";
import { usePersonaje } from "../src/hooks/usePersonaje";
import { usePerfil } from "../src/hooks/usePerfil";
import { usePlan } from "../src/hooks/usePlan";
import { useRacha } from "../src/hooks/useRacha";
import { useTareas } from "../src/hooks/useTareas";
import { itemsDelDia } from "../src/storage/miDia";
import { habitosDeHoy } from "../src/storage/plan";
import { hoy as fechaHoy } from "../src/utils/fechas";
import { minutosDelDia } from "../src/utils/horas";
import { tareasDeHoy } from "../src/utils/tareasProgramadas";

// El cuy entrenador cambia según cuánto llevas del día
const cuyImagenes = {
  agua: require("../assets/images/cuy/agua.jpg"),
  cuerda: require("../assets/images/cuy/cuerda.jpg"),
  pesas: require("../assets/images/cuy/pesas.jpg"),
  boxeando: require("../assets/images/cuy/boxeando.jpg"),
};

function mensajeCuy(progreso, total) {
  if (total === 0)
    return {
      img: cuyImagenes.agua,
      titulo: "Empieza tu día",
      texto: "Agrega un hábito o una tarea. El cuy te está esperando.",
    };
  if (progreso >= 1)
    return {
      img: cuyImagenes.boxeando,
      titulo: "¡Día completado! 🥊",
      texto: "Cumpliste todo. Esa es tu mejor versión.",
    };
  if (progreso >= 0.5)
    return {
      img: cuyImagenes.pesas,
      titulo: "Vas con toda 💪",
      texto: "Ya pasaste la mitad, no aflojes ahora.",
    };
  if (progreso > 0)
    return {
      img: cuyImagenes.cuerda,
      titulo: "Arrancaste",
      texto: "Cada cosa que marcas cuenta. Sigue así.",
    };
  return {
    img: cuyImagenes.agua,
    titulo: "Toma agua y arranca",
    texto: "Aún no marcas nada hoy. Empieza por lo más fácil.",
  };
}

const COLOR_PRIORIDAD = {
  Alta: colors.danger,
  Media: colors.warning,
  Baja: colors.success,
};
const ORDEN_PRIORIDAD = { Alta: 0, Media: 1, Baja: 2 };

// Momentos del día para agrupar los hábitos por su hora
const MOMENTOS = [
  { id: "manana", titulo: "Mañana", icono: "partly-sunny-outline", hasta: 12 * 60 },
  { id: "tarde", titulo: "Tarde", icono: "sunny-outline", hasta: 18 * 60 },
  { id: "noche", titulo: "Noche", icono: "moon-outline", hasta: 24 * 60 },
  { id: "libre", titulo: "Cuando puedas", icono: "time-outline", hasta: Infinity },
];

function momentoDe(habito) {
  const min = minutosDelDia(habito.hora); // sin hora → después de medianoche
  return MOMENTOS.find((m) => min < m.hasta).id;
}

// Lo pendiente arriba; lo hecho baja (sigue visible para poder deshacer)
const pendientesPrimero = (lista) => [
  ...lista.filter((i) => !i.completada),
  ...lista.filter((i) => i.completada),
];

export default function HoyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Los hooks recargan al ganar foco y aplican el reset diario
  const { tareas: todasLasTareas, toggle: toggleTarea } = useTareas();
  // Las programadas para otro día no cuentan hoy (salen en Tareas y Calendario)
  const tareas = tareasDeHoy(todasLasTareas, fechaHoy());
  const { perfil } = usePerfil();
  const { gastos } = useGastos();
  const { plan, marcarHabito, error: errorPlan, reintentar } = usePlan();
  // usePersonaje también hace el cierre del día (quita vida por hábitos
  // diarios que no se cumplieron ayer) al abrir la app
  const { personaje } = usePersonaje();
  const { comida, dia: diaComida, totales: comidaHoy } = useComida({
    reloj: false,
  });
  const { datos: miDia } = useMiDia();
  const { listas } = useListas();
  // Racha general: días seguidos avanzando (se actualiza al marcar aquí mismo)
  const { estado: estadoRacha } = useRacha();
  // Google Calendar (si hay alguno conectado): lo que viene hoy
  const externos = useCalendariosExternos();

  // Marcar una tarea: vibración suave solo al completar.
  // (Los hábitos se marcan dentro de TarjetaHabito, que ya vibra por su cuenta.)
  function marcarTarea(tarea) {
    if (!tarea.completada)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    toggleTarea(tarea.id);
  }

  // Hábitos que tocan hoy, por hora. Cuenta como hecho si está marcado
  // "completo" o "minimo". Mientras el plan carga, no hay ninguno.
  const hoyStr = fechaHoy();
  const habitos = (plan ? habitosDeHoy(plan) : [])
    .sort((a, b) => minutosDelDia(a.hora) - minutosDelDia(b.hora))
    .map((h) => ({ ...h, completada: !!h.dias[hoyStr] }));
  const tareasOrdenadas = [...tareas].sort(
    (a, b) =>
      (ORDEN_PRIORIDAD[a.prioridad] ?? 3) - (ORDEN_PRIORIDAD[b.prioridad] ?? 3),
  );

  // Hábitos por momento del día (solo los momentos que tienen algo)
  const grupos = MOMENTOS.map((m) => ({
    ...m,
    items: pendientesPrimero(habitos.filter((h) => momentoDe(h) === m.id)),
  })).filter((g) => g.items.length > 0);

  const total = habitos.length + tareas.length;
  const hechos =
    habitos.filter((h) => h.completada).length +
    tareas.filter((t) => t.completada).length;
  const progreso = total > 0 ? hechos / total : 0;
  const cuy = mensajeCuy(progreso, total);

  const hoyDateStr = new Date().toDateString();
  const gastoHoy = gastos
    .filter((g) => new Date(g.fecha).toDateString() === hoyDateStr)
    .reduce((s, g) => s + (Number(g.monto) || 0), 0);

  const hora = new Date().getHours();
  const saludo =
    hora < 12 ? "Buenos días" : hora < 18 ? "Buenas tardes" : "Buenas noches";
  // Primer nombre del perfil. Sin perfil todavía: saludo genérico.
  const nombre = perfil.nombre?.trim().split(" ")[0] ?? "";

  const progresoDia = (
    <View>
      <View style={styles.cuyRow}>
        <Image source={cuy.img} style={styles.cuyImg} contentFit="cover" />
        <View style={styles.cuyInfo}>
          <Text style={styles.cuyTitulo}>{cuy.titulo}</Text>
          <Text style={styles.cuyTexto}>{cuy.texto}</Text>
        </View>
        <Text style={styles.progresoPct}>{Math.round(progreso * 100)}%</Text>
      </View>
      <View
        style={styles.progresoBar}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Progreso del día: ${hechos} de ${total}`}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progreso * 100) }}
      >
        <View style={[styles.progresoFill, { width: `${progreso * 100}%` }]} />
      </View>
      <Text style={styles.progresoSub}>
        {hechos} de {total} hech{total === 1 ? "a" : "as"} hoy
      </Text>
    </View>
  );

  const kcalMeta = comida?.metas.calorias ?? 0;
  const aguaMeta = comida?.metas.aguaMl ?? 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + espacio.md }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header (la pestaña Hoy no lleva barra de título: el saludo manda) */}
      <View style={styles.header}>
        <View style={styles.headerTexto}>
          <Text style={styles.saludo}>{saludo}</Text>
          <Text style={styles.nombre} numberOfLines={1}>
            {nombre || "¡Hola!"} 👋
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push("/perfil")}
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
        >
          <Avatar foto={perfil.foto} nombre={nombre} tamano={44} />
        </TouchableOpacity>
      </View>

      {/* Nivel, vida, XP y oro + progreso del día, en una sola tarjeta */}
      {personaje ? (
        <TarjetaPersonaje personaje={personaje} pie={progresoDia} />
      ) : (
        <View style={styles.tarjeta}>{progresoDia}</View>
      )}

      {/* Racha general: días seguidos avanzando en tus objetivos */}
      <TarjetaRacha estado={estadoRacha} onPress={() => router.push("/racha")} />

      {/* Jefe de la semana: la XP de hoy le pega */}
      <TarjetaJefe personaje={personaje} compacta onPress={() => router.push("/personaje")} />

      {/* Mini widgets: comida, agua y gasto de hoy */}
      <View style={styles.widgets}>
        <Widget
          icono="restaurant-outline"
          color={colors.warning}
          valor={Math.round(comidaHoy.calorias).toLocaleString("es-CO")}
          meta={kcalMeta ? `/ ${kcalMeta.toLocaleString("es-CO")}` : null}
          etiqueta="kcal"
          avance={kcalMeta ? comidaHoy.calorias / kcalMeta : null}
          onPress={() => router.push("/comida")}
        />
        <Widget
          icono="water-outline"
          color={colors.info}
          valor={((diaComida.aguaMl ?? 0) / 1000).toLocaleString("es-CO", {
            maximumFractionDigits: 1,
          })}
          meta={aguaMeta ? `/ ${(aguaMeta / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })}` : null}
          etiqueta="litros"
          avance={aguaMeta ? (diaComida.aguaMl ?? 0) / aguaMeta : null}
          onPress={() => router.push("/comida")}
        />
        <Widget
          icono="wallet-outline"
          color={colors.success}
          valor={`$${gastoHoy.toLocaleString("es-CO")}`}
          etiqueta="gastado"
          onPress={() => router.push("/gastos?tab=Gastos")}
        />
      </View>

      {/* Agenda de hoy: eventos de Google Calendar (solo si hay conectado) */}
      <TarjetaAgenda externos={externos} hoyStr={hoyStr} onPress={() => router.push("/calendario")} />

      {/* Accesos: Mi día (avance) y Listas (lo que falta) */}
      <View style={styles.accesos}>
        <Acceso
          icono="sunny-outline"
          titulo="Mi día"
          detalle={resumenMiDia(miDia, hoyStr)}
          onPress={() => router.push("/midia")}
        />
        <Acceso
          icono="cart-outline"
          titulo="Listas"
          detalle={resumenListas(listas)}
          onPress={() => router.push("/listas")}
        />
      </View>

      {errorPlan && (
        <TouchableOpacity
          style={styles.avisoError}
          onPress={reintentar}
          accessibilityRole="button"
          accessibilityLabel="No se pudieron cargar tus hábitos. Reintentar"
        >
          <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
          <Text style={styles.avisoErrorTexto}>
            No se pudieron cargar tus hábitos. Toca para reintentar.
          </Text>
        </TouchableOpacity>
      )}

      {total === 0 ? (
        <View>
          <EstadoVacio
            icono="sunny-outline"
            titulo="Nada para hoy todavía"
            subtitulo="Agrega un hábito o una tarea para empezar"
          />
          <View style={styles.vacioBotones}>
            <Boton titulo="Nuevo hábito" onPress={() => router.push("/rutinas")} />
            <Boton titulo="Nueva tarea" onPress={() => router.push("/tareas")} />
          </View>
        </View>
      ) : (
        <>
          {/* Hábitos por momento del día */}
          {grupos.map((g) => (
            <View key={g.id}>
              <Seccion
                icono={g.icono}
                titulo={g.titulo}
                hechos={g.items.filter((i) => i.completada).length}
                total={g.items.length}
              />
              {g.items.map((h) => (
                <TarjetaHabito
                  key={h.id}
                  habito={h}
                  onMarcar={(t) => marcarHabito(h.id, t)}
                />
              ))}
            </View>
          ))}

          {/* Tareas por prioridad */}
          {tareas.length > 0 && (
            <Seccion
              icono="checkmark-circle-outline"
              titulo="Tareas"
              hechos={tareas.filter((t) => t.completada).length}
              total={tareas.length}
              onPress={() => router.push("/tareas")}
            />
          )}
          {pendientesPrimero(tareasOrdenadas).map((t) => (
            <FilaMarcable
              key={t.id}
              completada={t.completada}
              onPress={() => marcarTarea(t)}
              etiqueta={`Tarea ${t.nombre}, prioridad ${t.prioridad}`}
              style={styles.fila}
              izquierda={
                <View style={[styles.check, t.completada && styles.checkDone]}>
                  {t.completada && (
                    <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                  )}
                </View>
              }
            >
              <Text style={[styles.filaNombre, t.completada && styles.completada]}>
                {t.nombre}
              </Text>
              <Text style={[styles.meta, { color: COLOR_PRIORIDAD[t.prioridad] }]}>
                Prioridad {t.prioridad?.toLowerCase()}
              </Text>
            </FilaMarcable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

// Título de un grupo ("Mañana 2/3"). Con onPress, lleva a la pantalla.
function Seccion({ icono, titulo, hechos, total, onPress }) {
  const contenido = (
    <>
      <Ionicons name={icono} size={16} color={colors.textSecondary} />
      <Text style={styles.seccionTitulo}>{titulo}</Text>
      <Text style={styles.seccionCuenta}>
        {hechos}/{total}
      </Text>
      {onPress ? (
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.seccion}>{contenido}</View>;
  return (
    <TouchableOpacity
      style={styles.seccion}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, ${hechos} de ${total}. Abrir`}
    >
      {contenido}
    </TouchableOpacity>
  );
}

// "3/7 hechas", "Arma tu día"
function resumenMiDia(datos, fecha) {
  if (!datos) return " ";
  const items = itemsDelDia(datos, fecha);
  if (items.length === 0) return "Arma tu día";
  const hechos = items.filter((i) => i.hecho).length;
  return hechos === items.length ? "¡Completo! 🎉" : `${hechos}/${items.length} hechas`;
}

// "5 pendientes", "Todo listo"
function resumenListas(listas) {
  if (listas.length === 0) return "Compras y cosas por llevar";
  const faltan = listas.reduce((n, l) => n + l.items.filter((i) => !i.hecho).length, 0);
  return faltan === 0 ? "Todo listo" : `${faltan} pendiente${faltan === 1 ? "" : "s"}`;
}

function Acceso({ icono, titulo, detalle, onPress }) {
  return (
    <TouchableOpacity
      style={styles.acceso}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}: ${detalle}`}
    >
      <Ionicons name={icono} size={20} color={colors.accent} />
      <View style={styles.accesoInfo}>
        <Text style={styles.accesoTitulo}>{titulo}</Text>
        <Text style={styles.accesoDetalle} numberOfLines={1}>
          {detalle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

// Tarjeta chica con un número del día y, si hay meta, una barrita de avance
function Widget({ icono, color, valor, meta, etiqueta, avance, onPress }) {
  const pct = avance == null ? null : Math.min(Math.max(avance, 0), 1);
  return (
    <TouchableOpacity
      style={styles.widget}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${valor} ${meta ?? ""} ${etiqueta}`}
    >
      <Ionicons name={icono} size={18} color={color} />
      <Text style={styles.widgetValor} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
        {meta ? <Text style={styles.widgetMeta}> {meta}</Text> : null}
      </Text>
      <Text style={styles.widgetEtiqueta}>{etiqueta}</Text>
      {pct != null ? (
        <View style={styles.widgetBarra}>
          <View
            style={[
              styles.widgetRelleno,
              { width: `${pct * 100}%`, backgroundColor: color },
            ]}
          />
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  accesos: { flexDirection: "row", gap: espacio.sm, marginBottom: espacio.lg },
  acceso: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.sm,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    minHeight: 56,
  },
  accesoInfo: { flex: 1 },
  accesoTitulo: { ...tipo.subtitulo, color: colors.text },
  accesoDetalle: { ...tipo.pie, color: colors.textSecondary },
  content: { padding: espacio.lg, paddingBottom: 40 },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: espacio.lg,
    gap: espacio.md,
  },
  headerTexto: { flex: 1 },
  saludo: { ...tipo.cuerpo, color: colors.textSecondary },
  nombre: { ...tipo.grande, color: colors.text },

  tarjeta: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta + 2,
    padding: 14,
    marginBottom: espacio.lg,
  },
  cuyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio.md,
    marginBottom: 10,
  },
  cuyImg: { width: 40, height: 40, borderRadius: 10 },
  cuyInfo: { flex: 1 },
  cuyTitulo: { ...tipo.subtitulo, fontSize: 14, color: colors.text },
  cuyTexto: { ...tipo.pie, color: colors.textSecondary, lineHeight: 16 },
  progresoPct: { fontSize: 20, fontWeight: "700", color: colors.success },
  progresoBar: {
    height: 6,
    backgroundColor: colors.input,
    borderRadius: 3,
    overflow: "hidden",
  },
  progresoFill: {
    height: "100%",
    backgroundColor: colors.success,
    borderRadius: 3,
  },
  progresoSub: { ...tipo.pie, color: colors.textSecondary, marginTop: 6 },

  widgets: { flexDirection: "row", gap: 10, marginBottom: espacio.md },
  widget: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    gap: 2,
    minHeight: 92,
  },
  widgetValor: { fontSize: 17, fontWeight: "700", color: colors.text, marginTop: 6 },
  widgetMeta: { fontSize: 11, fontWeight: "400", color: colors.textSecondary },
  widgetEtiqueta: { ...tipo.pie, fontSize: 11, color: colors.textSecondary },
  widgetBarra: {
    height: 3,
    backgroundColor: colors.input,
    borderRadius: 2,
    overflow: "hidden",
    marginTop: 6,
  },
  widgetRelleno: { height: "100%", borderRadius: 2 },

  seccion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: espacio.lg,
    marginBottom: espacio.sm,
    minHeight: 28,
  },
  seccionTitulo: { ...tipo.subtitulo, color: colors.text, flex: 1 },
  seccionCuenta: { ...tipo.pie, color: colors.textSecondary },

  vacioBotones: { marginTop: espacio.xl },
  avisoError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.danger + "22",
    borderRadius: radio.tarjeta - 2,
    padding: espacio.md,
    minHeight: 48,
    marginTop: espacio.sm,
  },
  avisoErrorTexto: { color: colors.text, fontSize: 13, flex: 1 },

  fila: { padding: 14, gap: espacio.md },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  checkDone: { backgroundColor: colors.success, borderColor: colors.success },
  filaNombre: { color: colors.text, fontSize: 15, fontWeight: "500" },
  completada: { textDecorationLine: "line-through", color: colors.textMuted },
  meta: { ...tipo.pie, color: colors.textSecondary, marginTop: 3 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
