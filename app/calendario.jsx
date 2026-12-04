import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Calendar, LocaleConfig } from "react-native-calendars";
import { colors } from "../src/constants/colors";
import { useActividades } from "../src/hooks/useActividades";
import { MapaCalor } from "../src/components/MapaCalor";
import { useResumenCalendario } from "../src/hooks/useResumenCalendario";
import { hoy } from "../src/utils/fechas";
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

export default function CalendarioScreen() {
  const router = useRouter();
  const [seleccionada, setSeleccionada] = useState(hoy());
  // Mes que se está viendo ("YYYY-MM-DD", siempre día 01)
  const [mesVisible, setMesVisible] = useState(hoy().slice(0, 8) + "01");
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
  // Desde hoy en adelante se puede programar una tarea para el día elegido
  const sePuedeProgramar = seleccionada >= hoy();
  const { actividades } = useActividades(seleccionada);

  // Convertimos el resumen al formato que pide la librería:
  // { "2026-11-06": { dots: [...], selected: true } }
  const marcados = {};
  const fechasConAlgo = new Set([...Object.keys(resumen), ...Object.keys(programadas)]);
  for (const fecha of fechasConAlgo) {
    const conteo = { ...resumen[fecha], programada: programadas[fecha]?.length ?? 0 };
    marcados[fecha] = {
      dots: Object.keys(TIPOS)
        .filter((tipo) => conteo[tipo])
        .map((tipo) => ({ key: tipo, color: TIPOS[tipo].color })),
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
  ].filter(Boolean);
  const diaVacio =
    actividades.length === 0 &&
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
        </View>
      </View>

      {/* Historial del día seleccionado */}
      <Text style={styles.diaTitulo}>{fechaLarga(seleccionada)}</Text>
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

      {sePuedeProgramar && (
        <TouchableOpacity
          style={styles.programarBtn}
          onPress={() => router.push(`/tareas?fecha=${seleccionada}`)}
          accessibilityRole="button"
        >
          <Ionicons name="add-circle-outline" size={18} color={TIPOS.programada.color} />
          <Text style={styles.programarTexto}>
            {seleccionada === hoy() ? "Agregar tarea para hoy" : "Programar tarea para este día"}
          </Text>
        </TouchableOpacity>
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
  content: { padding: 20, paddingBottom: 40 },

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

  diaTitulo: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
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
  programarBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  programarTexto: { color: colors.text, fontSize: 14, fontWeight: "500" },
  info: { flex: 1 },
  nombre: { color: colors.text, fontSize: 14, fontWeight: "500" },
  detalle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
});
