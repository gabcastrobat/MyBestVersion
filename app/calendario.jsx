import { Ionicons } from "@expo/vector-icons";
// Directo (sin sincronizar): la vista elegida es preferencia de este teléfono
import AsyncStorageLocal from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Calendar, LocaleConfig } from "react-native-calendars";
import { agenda, eventosDelDia, minutosAHora } from "../src/calendario/eventos";
import { CALENDARIOS } from "../src/calendario/estilo";
import { Chips } from "../src/components/Chips";
import { GrillaHoras } from "../src/components/calendario/GrillaHoras";
import { HojaCalendarios } from "../src/components/calendario/HojaCalendarios";
import { VistaAgenda } from "../src/components/calendario/VistaAgenda";
import { colors } from "../src/constants/colors";
import { useActividades } from "../src/hooks/useActividades";
import { useCalendariosExternos } from "../src/hooks/useCalendariosExternos";
import { useEventosCalendario } from "../src/hooks/useEventosCalendario";
import { MapaCalor } from "../src/components/MapaCalor";
import { useResumenCalendario } from "../src/hooks/useResumenCalendario";
import { diasDeLaSemana, hoy, sumarDias } from "../src/utils/fechas";
import { estaVencida } from "../src/utils/tareasProgramadas";

// Calendario en español (la librería viene en inglés por defecto)
LocaleConfig.locales.es = {
  monthNames: [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ],
  monthNamesShort: [
    "Ene", "Feb", "Mar", "Abr", "May", "Jun",
    "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
  ],
  dayNames: [
    "Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado",
  ],
  dayNamesShort: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"],
  today: "Hoy",
};
LocaleConfig.defaultLocale = "es";

// Un color por tipo: el mismo en los puntos y en la leyenda. Ninguno usa
// el rojo, que en la app significa error o peligro.
const TIPOS = {
  habito: { color: colors.accent, icono: "🔥", label: "Hábito" },
  tarea: { color: colors.success, icono: "✅", label: "Tarea" },
  entreno: { color: colors.warning, icono: "🏋️", label: "Entreno" },
  bitacora: { color: "#FF9E7A", icono: "📖", label: "Bitácora" },
  comida: { color: colors.info, icono: "🍽️", label: "Comida" },
  enfoque: { color: "#7AD7F0", icono: "⏱️", label: "Enfoque" },
  // Lo que está por hacer (tareas con fecha): el único punto que no es
  // algo ya hecho, por eso tampoco entra en el mapa de calor
  programada: { color: "#FF7AC6", icono: "📌", label: "Programada" },
};
// Las rutinas de antes son hábitos: se muestran igual
const TIPO_DE = (tipo) => (tipo === "rutina" ? "habito" : tipo);

// "2026-11-06" → "Viernes, 6 de noviembre de 2026" (solo la primera en
// mayúscula: textTransform "capitalize" daría "6 De Noviembre De 2026")
function fechaLarga(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  const texto = new Date(a, m - 1, d).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const rangoDe = (ev) =>
  ev.inicio === null ? "Todo el día" : `${minutosAHora(ev.inicio)} – ${minutosAHora(ev.fin)}`;

// Un evento de Google Calendar: solo se ve (se edita en Google)
function detalleExterno(ev) {
  Alert.alert(
    ev.titulo,
    [
      `${mayuscula(aDate(ev.fecha).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" }))} · ${rangoDe(ev)}`,
      ev.lugar ? `📍 ${ev.lugar}` : null,
      `🗓️ ${ev.calNombre}`,
      "",
      "Viene de Google Calendar: para cambiarlo, edítalo allá.",
    ]
      .filter((l) => l !== null)
      .join("\n"),
  );
}

// ─── Pantalla: Día · Semana · Mes · Agenda, como Google Calendar ──────────

const VISTAS = [
  { valor: "dia", texto: "Día" },
  { valor: "semana", texto: "Semana" },
  { valor: "mes", texto: "Mes" },
  { valor: "agenda", texto: "Agenda" },
];
const K_VISTA = "calendario_vista";
const DIAS_AGENDA = 30;

const aDate = (fecha) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
};
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Título de la barra: "Vie, 4 de diciembre" (día) o "Diciembre 2026" (semana)
function tituloDe(vista, fecha, semana) {
  if (vista === "dia") {
    return mayuscula(
      aDate(fecha).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "long" }),
    );
  }
  // Mes y año por separado: toLocaleDateString con los dos da "diciembre de 2026"
  const mes = (f, month) =>
    mayuscula(aDate(f).toLocaleDateString("es-CO", { month }).replace(".", ""));
  const [primero, ultimo] = [semana[0], semana[6]];
  const anio = ultimo.slice(0, 4);
  if (primero.slice(0, 7) === ultimo.slice(0, 7)) return `${mes(primero, "long")} ${anio}`;
  return `${mes(primero, "short")} – ${mes(ultimo, "short")} ${anio}`;
}

export default function CalendarioScreen() {
  const router = useRouter();
  const hoyStr = hoy();
  const [vista, setVista] = useState("semana");
  const [seleccionada, setSeleccionada] = useState(hoyStr);
  // "Mis calendarios": cuáles se ocultan en Día / Semana / Agenda. Clave: el
  // tipo ("tarea", "habito", "midia") o "ext:<id>" para uno de Google.
  const [ocultos, setOcultos] = useState({});
  const [diasAgenda, setDiasAgenda] = useState(DIAS_AGENDA);
  const [hojaGoogle, setHojaGoogle] = useState(false);
  const datosPropios = useEventosCalendario();
  const externos = useCalendariosExternos();
  const datos = useMemo(
    () => ({ ...datosPropios, externos: externos.porDia }),
    [datosPropios, externos.porDia],
  );

  // Recordar la última vista elegida (como Google)
  useEffect(() => {
    AsyncStorageLocal.getItem(K_VISTA)
      .then((v) => VISTAS.some((x) => x.valor === v) && setVista(v))
      .catch(() => {});
  }, []);

  function cambiarVista(v) {
    setVista(v);
    AsyncStorageLocal.setItem(K_VISTA, v).catch(() => {});
  }

  function verDia(fecha) {
    setSeleccionada(fecha);
    cambiarVista("dia");
  }

  const semana = useMemo(() => diasDeLaSemana(aDate(seleccionada)), [seleccionada]);
  const diasVisibles = vista === "dia" ? [seleccionada] : semana;

  const claveFiltro = (e) => (e.tipo === "externo" ? `ext:${e.calId}` : e.tipo);
  const filtrar = (eventos) => eventos.filter((e) => !ocultos[claveFiltro(e)]);
  const alternar = (clave) => setOcultos((o) => ({ ...o, [clave]: !o[clave] }));
  // Chips de filtro: los de la app y luego cada calendario de Google
  const filtros = [
    ...Object.entries(CALENDARIOS).map(([tipo, cal]) => ({ clave: tipo, color: cal.color, label: cal.label })),
    ...externos.calendarios.map((c) => ({ clave: `ext:${c.id}`, color: c.color, label: c.nombre, error: !!c.error })),
  ];

  const eventosPorDia = useMemo(() => {
    const porDia = {};
    for (const f of diasVisibles) {
      porDia[f] = filtrar(eventosDelDia(datos, f, hoyStr));
    }
    return porDia;
    // diasVisibles cambia de identidad en cada render; su contenido lo dan vista y seleccionada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, vista, seleccionada, ocultos, hoyStr]);

  // Agenda: desde el día elegido (o desde hoy, si se eligió uno pasado)
  const desdeAgenda = seleccionada >= hoyStr ? seleccionada : hoyStr;
  const diasDeAgenda =
    vista === "agenda"
      ? agenda(datos, desdeAgenda, diasAgenda, hoyStr)
          .map((d) => ({ ...d, eventos: filtrar(d.eventos) }))
          .filter((d) => d.eventos.length > 0)
      : [];

  function mover(delta) {
    setSeleccionada((f) => sumarDias(f, vista === "dia" ? delta : 7 * delta));
  }

  // Tocar un hueco (o el +): nueva tarea para ese día y hora
  function crearEn(fecha, minutos = null) {
    if (fecha < hoyStr) {
      Alert.alert("Ese día ya pasó", "Las tareas se programan de hoy en adelante.");
      return;
    }
    const conHora = Number.isFinite(minutos) ? `&min=${minutos}` : "";
    router.push(`/tareas?fecha=${fecha}${conHora}`);
  }

  function abrirEvento(ev) {
    if (ev.tipo === "externo") {
      detalleExterno(ev);
      return;
    }
    if (ev.tipo === "tarea") router.push(`/tareas?editar=${ev.refId}`);
    else if (ev.tipo === "habito") router.push("/rutinas");
    else router.push("/midia");
  }

  return (
    <View style={st.pantalla}>
      {/* Barra: ‹ título › y "Hoy" */}
      {vista !== "mes" && (
        <View style={st.barra}>
          {vista !== "agenda" && (
            <TouchableOpacity
              onPress={() => mover(-1)}
              style={st.flecha}
              accessibilityRole="button"
              accessibilityLabel={vista === "dia" ? "Día anterior" : "Semana anterior"}
            >
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>
          )}
          <Text style={st.titulo} numberOfLines={1}>
            {vista === "agenda" ? "Agenda" : tituloDe(vista, seleccionada, semana)}
          </Text>
          {vista !== "agenda" && (
            <TouchableOpacity
              onPress={() => mover(1)}
              style={st.flecha}
              accessibilityRole="button"
              accessibilityLabel={vista === "dia" ? "Día siguiente" : "Semana siguiente"}
            >
              <Ionicons name="chevron-forward" size={22} color={colors.text} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={st.hoyBtn}
            onPress={() => setSeleccionada(hoyStr)}
            accessibilityRole="button"
          >
            <Text style={st.hoyTexto}>Hoy</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={st.controles}>
        <Chips opciones={VISTAS} valor={vista} onCambiar={cambiarVista} color={colors.accent} />
        {vista !== "mes" && (
          <View style={st.filtros} accessibilityLabel="Calendarios visibles">
            {filtros.map((f) => {
              const activo = !ocultos[f.clave];
              return (
                <TouchableOpacity
                  key={f.clave}
                  style={[st.filtro, activo && { borderColor: f.color }]}
                  onPress={() => alternar(f.clave)}
                  onLongPress={f.clave.startsWith("ext:") ? () => setHojaGoogle(true) : undefined}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: activo }}
                  accessibilityLabel={f.label}
                >
                  <View
                    style={[
                      st.filtroCaja,
                      { borderColor: f.color },
                      activo && { backgroundColor: f.color },
                    ]}
                  >
                    {activo && <Ionicons name="checkmark" size={11} color={colors.onAccent} />}
                  </View>
                  <Text
                    style={[st.filtroTexto, activo && { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {f.label}
                  </Text>
                  {f.error ? <Ionicons name="alert-circle" size={13} color={colors.warning} /> : null}
                </TouchableOpacity>
              );
            })}
            {/* Conectar / administrar Google Calendar */}
            <TouchableOpacity
              style={[st.filtro, st.filtroGoogle]}
              onPress={() => setHojaGoogle(true)}
              accessibilityRole="button"
              accessibilityLabel={
                externos.calendarios.length ? "Administrar Google Calendar" : "Conectar Google Calendar"
              }
            >
              <Ionicons
                name={externos.calendarios.length ? "settings-outline" : "add"}
                size={14}
                color={colors.textSecondary}
              />
              <Text style={st.filtroTexto}>
                {externos.calendarios.length ? "Google" : "Google Calendar"}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {vista === "mes" ? (
        <VistaMes
          seleccionada={seleccionada}
          setSeleccionada={setSeleccionada}
          onVerDia={verDia}
          externos={externos}
          ocultos={ocultos}
        />
      ) : vista === "agenda" ? (
        <VistaAgenda
          dias={diasDeAgenda}
          hoyStr={hoyStr}
          onEvento={abrirEvento}
          onDia={verDia}
          onMas={() => setDiasAgenda((n) => n + DIAS_AGENDA)}
        />
      ) : (
        <GrillaHoras
          dias={diasVisibles}
          eventosPorDia={eventosPorDia}
          hoyStr={hoyStr}
          onHueco={crearEn}
          onEvento={abrirEvento}
          onDia={vista === "semana" ? verDia : undefined}
          onDeslizar={mover}
        />
      )}

      {/* + flotante, como en Google Calendar */}
      <TouchableOpacity
        style={st.fab}
        onPress={() => crearEn(seleccionada >= hoyStr ? seleccionada : hoyStr)}
        accessibilityRole="button"
        accessibilityLabel="Nueva tarea programada"
      >
        <Ionicons name="add" size={30} color={colors.onAccent} />
      </TouchableOpacity>

      <HojaCalendarios visible={hojaGoogle} onClose={() => setHojaGoogle(false)} externos={externos} />
    </View>
  );
}

const st = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  barra: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingTop: 4,
    gap: 4,
  },
  flecha: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  titulo: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "700", paddingHorizontal: 4 },
  hoyBtn: {
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    minHeight: 36,
    justifyContent: "center",
  },
  hoyTexto: { color: colors.text, fontWeight: "600" },
  controles: { paddingHorizontal: 16, paddingTop: 8 },
  filtros: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -4, marginBottom: 8 },
  filtro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    minHeight: 32,
  },
  filtroGoogle: { borderStyle: "dashed", gap: 4 },
  filtroCaja: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  filtroTexto: { color: colors.textMuted, fontSize: 12, fontWeight: "500", maxWidth: 140 },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});

// ─── Vista Mes: el calendario mensual con puntos, el detalle del día y el
// mapa de calor del año (lo que antes era toda la pantalla) ────────────────
function VistaMes({ seleccionada, setSeleccionada, onVerDia, externos, ocultos }) {
  const router = useRouter();
  // Mes que se está viendo ("YYYY-MM-DD", siempre día 01)
  const [mesVisible, setMesVisible] = useState(seleccionada.slice(0, 8) + "01");
  // "Ancla" del calendario: mes al que saltamos con los botones de año o "Hoy".
  // `saltos` cuenta cada salto: al cambiar la `key`, React vuelve a crear el
  // calendario en el mes del ancla (aunque el ancla sea la misma que antes).
  const [ancla, setAncla] = useState(mesVisible);
  const [saltos, setSaltos] = useState(0);

  function saltarA(mes) {
    setMesVisible(mes);
    setAncla(mes);
    setSaltos((n) => n + 1);
  }

  const scroll = useRef(null);
  const { resumen, dias, programadas } = useResumenCalendario();
  const extra = dias[seleccionada] ?? { bitacoras: [], kcal: 0, comidas: 0, gasto: 0 };
  const porHacer = programadas[seleccionada] ?? [];
  const { actividades } = useActividades(seleccionada);
  // Google Calendar: los calendarios visibles (los mismos chips de Día/Semana)
  const calsGoogle = externos.calendarios.filter((c) => !ocultos[`ext:${c.id}`]);
  const idsGoogle = new Set(calsGoogle.map((c) => c.id));
  const deGoogle = eventosDelDia({ externos: externos.porDia }, seleccionada, hoy()).filter((e) =>
    idsGoogle.has(e.calId),
  );

  // Convertimos el resumen al formato que pide la librería:
  // { "2026-11-06": { dots: [...], selected: true } }
  const marcados = {};
  const fechasConAlgo = new Set([
    ...Object.keys(resumen),
    ...Object.keys(programadas),
    ...(calsGoogle.length ? Object.keys(externos.porDia) : []),
  ]);
  for (const fecha of fechasConAlgo) {
    const conteo = { ...resumen[fecha], programada: programadas[fecha]?.length ?? 0 };
    // Un punto por calendario de Google con algo ese día
    const conGoogle = new Set((externos.porDia[fecha] ?? []).map((e) => e.calId));
    marcados[fecha] = {
      dots: [
        ...Object.keys(TIPOS)
          .filter((tipo) => conteo[tipo])
          .map((tipo) => ({ key: tipo, color: TIPOS[tipo].color })),
        ...calsGoogle.filter((c) => conGoogle.has(c.id)).map((c) => ({ key: `ext:${c.id}`, color: c.color })),
      ],
    };
  }
  marcados[seleccionada] = {
    ...marcados[seleccionada],
    selected: true,
    selectedColor: colors.input,
  };

  function saltarAnio(delta) {
    const anio = Number(mesVisible.slice(0, 4)) + delta;
    saltarA(`${anio}${mesVisible.slice(4)}`);
  }

  function irAHoy() {
    const h = hoy();
    setSeleccionada(h);
    saltarA(h.slice(0, 8) + "01");
  }

  const anioVisible = Number(mesVisible.slice(0, 4));
  const contar = (t) => actividades.filter((a) => TIPO_DE(a.tipo) === t).length;
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const resumenDia = [
    contar("habito") && plural(contar("habito"), "hábito", "hábitos"),
    contar("tarea") && plural(contar("tarea"), "tarea", "tareas"),
    contar("entreno") && plural(contar("entreno"), "entreno", "entrenos"),
    contar("enfoque") && plural(contar("enfoque"), "bloque de enfoque", "bloques de enfoque"),
    extra.bitacoras.length &&
      plural(extra.bitacoras.length, "bitácora", "bitácoras"),
    porHacer.length &&
      plural(porHacer.length, "tarea por hacer", "tareas por hacer"),
    deGoogle.length && plural(deGoogle.length, "evento de Google", "eventos de Google"),
  ].filter(Boolean);
  const diaVacio =
    actividades.length === 0 &&
    deGoogle.length === 0 &&
    porHacer.length === 0 &&
    extra.bitacoras.length === 0 &&
    extra.comidas === 0 &&
    extra.gasto === 0;

  return (
    <ScrollView ref={scroll} style={styles.container} contentContainerStyle={styles.content}>
      {/* Navegación por años */}
      <View style={styles.aniosRow}>
        <TouchableOpacity onPress={() => saltarAnio(-1)}>
          <Text style={styles.anioBtn}>‹ {anioVisible - 1}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hoyBtn} onPress={irAHoy}>
          <Text style={styles.hoyTexto}>Hoy</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => saltarAnio(1)}>
          <Text style={styles.anioBtn}>{anioVisible + 1} ›</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.calendarCard}>
        <Calendar
          key={saltos}
          current={ancla}
          firstDay={1} // la semana empieza el lunes
          enableSwipeMonths
          markingType="multi-dot"
          markedDates={marcados}
          onDayPress={(day) => setSeleccionada(day.dateString)}
          onMonthChange={(m) => setMesVisible(m.dateString.slice(0, 8) + "01")}
          theme={{
            calendarBackground: colors.card,
            monthTextColor: colors.text,
            textMonthFontWeight: "700",
            arrowColor: colors.text,
            textSectionTitleColor: colors.textSecondary,
            dayTextColor: colors.text,
            textDisabledColor: colors.textMuted,
            todayTextColor: colors.success,
            selectedDayTextColor: colors.text,
          }}
        />
        {/* Leyenda */}
        <View style={styles.leyenda}>
          {Object.entries(TIPOS).map(([tipo, t]) => (
            <View key={tipo} style={styles.leyendaItem}>
              <View style={[styles.punto, { backgroundColor: t.color }]} />
              <Text style={styles.leyendaTexto}>{t.label}</Text>
            </View>
          ))}
          {calsGoogle.map((c) => (
            <View key={c.id} style={styles.leyendaItem}>
              <View style={[styles.punto, { backgroundColor: c.color }]} />
              <Text style={styles.leyendaTexto} numberOfLines={1}>
                {c.nombre}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Historial del día seleccionado */}
      <View style={styles.diaTituloFila}>
        <Text style={styles.diaTitulo}>{fechaLarga(seleccionada)}</Text>
        <TouchableOpacity
          style={styles.verHorario}
          onPress={() => onVerDia(seleccionada)}
          accessibilityRole="button"
          accessibilityLabel="Ver el día por horas"
        >
          <Ionicons name="time-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.verHorarioTexto}>Por horas</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.diaSub}>
        {resumenDia.length
          ? resumenDia.join(" · ")
          : extra.comidas > 0 || extra.gasto > 0
            ? "Sin hábitos ni tareas"
            : "Sin registros"}
      </Text>

      {/* Comida y gasto del día: un toque lleva a la pantalla */}
      {(extra.comidas > 0 || extra.gasto > 0) && (
        <View style={styles.chipsDia}>
          {extra.comidas > 0 && (
            <TouchableOpacity
              style={styles.chipDia}
              onPress={() => router.push("/comida")}
              accessibilityRole="button"
            >
              <Ionicons name="restaurant-outline" size={14} color={TIPOS.comida.color} />
              <Text style={styles.chipDiaTexto}>
                {extra.kcal.toLocaleString("es-CO")} kcal · {extra.comidas}{" "}
                {extra.comidas === 1 ? "comida" : "comidas"}
              </Text>
            </TouchableOpacity>
          )}
          {extra.gasto > 0 && (
            <TouchableOpacity
              style={styles.chipDia}
              onPress={() => router.push("/gastos")}
              accessibilityRole="button"
            >
              <Ionicons name="wallet-outline" size={14} color={colors.success} />
              <Text style={styles.chipDiaTexto}>
                ${extra.gasto.toLocaleString("es-CO")} gastados
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Eventos de Google Calendar de ese día (solo para ver) */}
      {deGoogle.map((ev) => (
        <TouchableOpacity
          key={ev.id}
          style={styles.item}
          onPress={() => detalleExterno(ev)}
          accessibilityRole="button"
          accessibilityLabel={`${ev.calNombre}: ${ev.titulo}, ${rangoDe(ev)}`}
        >
          <View style={[styles.barraGoogle, { backgroundColor: ev.color }]} />
          <View style={styles.info}>
            <Text style={styles.nombre} numberOfLines={2}>
              {ev.titulo}
            </Text>
            <Text style={styles.detalle} numberOfLines={1}>
              {rangoDe(ev)} · {ev.calNombre}
              {ev.lugar ? ` · ${ev.lugar}` : ""}
            </Text>
          </View>
        </TouchableOpacity>
      ))}

      {/* Tareas programadas para ese día (pendientes): un toque lleva a Tareas */}
      {porHacer.map((t) => {
        const vencida = estaVencida(t, hoy());
        return (
          <TouchableOpacity
            key={t.id}
            style={styles.item}
            onPress={() => router.push("/tareas")}
            accessibilityRole="button"
            accessibilityLabel={`Tarea ${vencida ? "vencida" : "programada"}: ${t.nombre}${
              t.hora ? `, a las ${t.hora}` : ""
            }`}
          >
            <Text style={styles.icono}>{TIPOS.programada.icono}</Text>
            <View style={styles.info}>
              <Text style={styles.nombre} numberOfLines={2}>
                {t.nombre}
              </Text>
              <Text style={[styles.detalle, vencida && { color: colors.warning }]}>
                {vencida ? "Vencida" : "Por hacer"} · {t.prioridad}
                {t.hora ? ` · ${t.hora}` : ""}
                {t.avisar ? " · 🔔" : ""}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        );
      })}

      {/* Bitácoras de ese día */}
      {extra.bitacoras.map((b) => (
        <TouchableOpacity
          key={b.id}
          style={styles.item}
          onPress={() => router.push("/bitacoras")}
          accessibilityRole="button"
        >
          <Text style={styles.icono}>{TIPOS.bitacora.icono}</Text>
          <View style={styles.info}>
            <Text style={styles.nombre} numberOfLines={1}>
              {b.titulo || b.texto.slice(0, 60)}
            </Text>
            <Text style={styles.detalle}>Bitácora</Text>
          </View>
        </TouchableOpacity>
      ))}

      {diaVacio ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyEmoji}>🗓️</Text>
          <Text style={styles.emptyText}>
            {seleccionada === hoy()
              ? "Aún no completas nada hoy. Marca un hábito o tarea y aparecerá aquí."
              : seleccionada > hoy()
                ? "Nada programado para este día todavía."
                : "No hay actividades registradas este día."}
          </Text>
        </View>
      ) : (
        actividades.map((a) => (
          <View key={a.id} style={styles.item}>
            <Text style={styles.icono}>{TIPOS[TIPO_DE(a.tipo)]?.icono ?? "•"}</Text>
            <View style={styles.info}>
              <Text style={styles.nombre}>{a.nombre}</Text>
              <Text style={styles.detalle}>
                {TIPOS[TIPO_DE(a.tipo)]?.label ?? a.tipo}
                {a.categoria ? ` · ${a.categoria}` : ""} ·{" "}
                {new Date(a.completadaEn).toLocaleTimeString("es-CO", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </Text>
            </View>
          </View>
        ))
      )}

      {/* El año completo: tocar un cuadrito abre ese día arriba */}
      <MapaCalor
        resumen={resumen}
        anio={anioVisible}
        seleccionada={seleccionada}
        onElegir={(f) => {
          setSeleccionada(f);
          saltarA(f.slice(0, 8) + "01");
          scroll.current?.scrollTo({ y: 0, animated: true });
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  // Abajo queda espacio para el botón + flotante
  content: { padding: 20, paddingTop: 4, paddingBottom: 100 },

  aniosRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  anioBtn: { color: colors.textSecondary, fontSize: 14, padding: 6 },
  hoyBtn: {
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  hoyTexto: { color: colors.text, fontWeight: "600" },

  calendarCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: "hidden",
    paddingBottom: 12,
    marginBottom: 24,
  },
  leyenda: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 16,
    rowGap: 6,
    marginTop: 4,
    paddingHorizontal: 12,
  },
  chipsDia: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chipDia: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 36,
  },
  chipDiaTexto: { color: colors.text, fontSize: 13 },
  leyendaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  leyendaTexto: { color: colors.textSecondary, fontSize: 12 },

  diaTituloFila: { flexDirection: "row", alignItems: "center", gap: 8 },
  diaTitulo: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
  verHorario: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 10,
    minHeight: 32,
  },
  verHorarioTexto: { color: colors.textSecondary, fontSize: 12 },
  diaSub: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },

  emptyBox: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  emptyEmoji: { fontSize: 28, marginBottom: 8 },
  emptyText: { color: colors.textMuted, fontSize: 14, textAlign: "center" },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },
  icono: { fontSize: 20 },
  barraGoogle: { width: 4, alignSelf: "stretch", borderRadius: 2, marginHorizontal: 9 },

  info: { flex: 1 },
  nombre: { color: colors.text, fontSize: 14, fontWeight: "500" },
  detalle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
