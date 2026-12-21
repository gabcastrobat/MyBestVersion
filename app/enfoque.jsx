import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Boton } from "../src/components/Boton";
import { Chips } from "../src/components/Chips";
import { colors } from "../src/constants/colors";
import { espacio, radio, tipo } from "../src/constants/tema";
import {
  cancelar,
  completarSiTermino,
  DURACIONES_ENFOQUE,
  FASES,
  getEnCurso,
  getSesiones,
  iniciar,
  pausar,
  reanudar,
  restante,
} from "../src/storage/enfoque";
import { pedirPermisos } from "../src/storage/notificaciones";
import { getTareas } from "../src/storage/tareas";
import { useVersionDatos } from "../src/sync/sesion";
import { hoy } from "../src/utils/fechas";
import { tareasDeHoy } from "../src/utils/tareasProgramadas";

const CIAN = "#7AD7F0";
const COLOR_FASE = { enfoque: CIAN, corto: colors.success, largo: colors.success };

const mmss = (seg) =>
  `${String(Math.floor(seg / 60)).padStart(2, "0")}:${String(seg % 60).padStart(2, "0")}`;

export default function EnfoqueScreen() {
  const versionDatos = useVersionDatos();
  const [enCurso, setEnCurso] = useState(null);
  const [segundos, setSegundos] = useState(0);
  const [fase, setFase] = useState("enfoque");
  const [minutos, setMinutos] = useState(25);
  const [tareas, setTareas] = useState([]);
  const [etiqueta, setEtiqueta] = useState(null); // { texto, tareaId } | null
  const [sesionesHoy, setSesionesHoy] = useState([]);
  // Aviso al terminar un bloque: { fase, sesion } | null
  const [terminado, setTerminado] = useState(null);

  const cargar = useCallback(async () => {
    const cerrado = await completarSiTermino();
    if (cerrado) {
      setTerminado(cerrado);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    const [e, ses, ts] = await Promise.all([getEnCurso(), getSesiones(), getTareas()]);
    setEnCurso(e);
    setSegundos(restante(e));
    const h = hoy();
    setSesionesHoy(ses.filter((s) => s.fecha === h));
    setTareas(tareasDeHoy(ts, h).filter((t) => !t.completada).slice(0, 6));
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (versionDatos < 0) return;
      cargar().catch((e) => console.log("Error cargando enfoque:", e));
    }, [cargar, versionDatos]),
  );

  // Al volver a la app (el bloque pudo terminar mientras estaba en segundo plano)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") cargar().catch(() => {});
    });
    return () => sub.remove();
  }, [cargar]);

  // Tic de 1 s mientras corre
  const corriendo = !!enCurso?.finEn;
  useEffect(() => {
    if (!corriendo) return;
    const t = setInterval(() => {
      const quedan = restante(enCurso);
      setSegundos(quedan);
      if (quedan <= 0) {
        clearInterval(t);
        cargar().catch(() => {});
      }
    }, 1000);
    return () => clearInterval(t);
  }, [corriendo, enCurso, cargar]);

  async function empezar(f = fase, min = f === "enfoque" ? minutos : FASES[f].minutos) {
    setTerminado(null);
    // Sin permiso igual funciona; solo no llega el aviso con la app cerrada
    pedirPermisos().catch(() => {});
    const e = await iniciar({
      fase: f,
      minutos: min,
      etiqueta: f === "enfoque" ? (etiqueta?.texto ?? null) : null,
      tareaId: f === "enfoque" ? (etiqueta?.tareaId ?? null) : null,
    });
    setFase(f);
    setEnCurso(e);
    setSegundos(restante(e));
  }

  async function pausarOReanudar() {
    const e = corriendo ? await pausar() : await reanudar();
    setEnCurso(e);
    setSegundos(restante(e));
  }

  function confirmarCancelar() {
    Alert.alert(
      "¿Dejar el bloque?",
      enCurso?.fase === "enfoque"
        ? "Si lo dejas ahora no cuenta como sesión. Está bien: mañana es otro día."
        : "Se termina el descanso.",
      [
        { text: "Seguir", style: "cancel" },
        {
          text: "Dejarlo",
          style: "destructive",
          onPress: async () => {
            await cancelar();
            setEnCurso(null);
            setSegundos(0);
          },
        },
      ],
    );
  }

  const faseActual = enCurso?.fase ?? fase;
  const total = enCurso?.duracionSeg ?? (fase === "enfoque" ? minutos : FASES[fase].minutos) * 60;
  const mostrado = enCurso ? segundos : total;
  const avance = enCurso ? 1 - segundos / total : 0;
  const color = COLOR_FASE[faseActual];
  const minutosHoy = sesionesHoy.reduce((s, x) => s + (x.minutos || 0), 0);
  // Cada 4 bloques de enfoque toca descanso largo
  const descansoSugerido = sesionesHoy.length > 0 && sesionesHoy.length % 4 === 0 ? "largo" : "corto";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Aviso de bloque terminado */}
      {terminado && !enCurso ? (
        <View style={[styles.aviso, { borderColor: color + "66" }]}>
          <Text style={styles.avisoTitulo}>
            {terminado.fase === "enfoque" ? "¡Bloque terminado! 🔥" : "Descanso terminado"}
          </Text>
          <Text style={styles.avisoTexto}>
            {terminado.fase === "enfoque"
              ? `${terminado.sesion?.minutos} min de enfoque. Ahora descansa un poco.`
              : "¿Listo para otro bloque?"}
          </Text>
          <Boton
            titulo={
              terminado.fase === "enfoque"
                ? `${FASES[descansoSugerido].titulo} (${FASES[descansoSugerido].minutos} min)`
                : `Otro bloque de ${minutos} min`
            }
            onPress={() =>
              terminado.fase === "enfoque" ? empezar(descansoSugerido) : empezar("enfoque")
            }
          />
        </View>
      ) : null}

      {/* Elegir fase (solo cuando no hay nada corriendo) */}
      {!enCurso ? (
        <Chips
          opciones={Object.entries(FASES).map(([valor, f]) => ({
            valor,
            texto: f.titulo,
            icono: f.icono,
          }))}
          valor={fase}
          onCambiar={setFase}
          color={COLOR_FASE[fase]}
        />
      ) : null}

      {/* Reloj */}
      <View style={styles.relojCaja}>
        <View style={[styles.reloj, { borderColor: color + (enCurso ? "FF" : "55") }]}>
          <Text style={styles.faseTexto}>{FASES[faseActual].titulo}</Text>
          <Text style={styles.tiempo} accessibilityRole="timer" accessibilityLabel={`Quedan ${mmss(mostrado)}`}>
            {mmss(mostrado)}
          </Text>
          {enCurso?.etiqueta ? (
            <Text style={styles.etiquetaReloj} numberOfLines={1}>
              {enCurso.etiqueta}
            </Text>
          ) : enCurso && !corriendo ? (
            <Text style={styles.etiquetaReloj}>En pausa</Text>
          ) : null}
        </View>
        <View style={styles.pista}>
          <View style={[styles.relleno, { width: `${avance * 100}%`, backgroundColor: color }]} />
        </View>
      </View>

      {/* Configuración del bloque */}
      {!enCurso && fase === "enfoque" ? (
        <>
          <Text style={styles.label}>Duración</Text>
          <View style={styles.fila}>
            {DURACIONES_ENFOQUE.map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.chip, minutos === m && { backgroundColor: CIAN }]}
                onPress={() => setMinutos(m)}
                accessibilityRole="radio"
                accessibilityState={{ selected: minutos === m }}
              >
                <Text style={[styles.chipTexto, minutos === m && styles.chipTextoActivo]}>
                  {m} min
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {tareas.length > 0 ? (
            <>
              <Text style={styles.label}>¿En qué te enfocas? (opcional)</Text>
              <View style={styles.fila}>
                {tareas.map((t) => {
                  const activa = etiqueta?.tareaId === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.chip, activa && { backgroundColor: CIAN }]}
                      onPress={() =>
                        setEtiqueta(activa ? null : { texto: t.nombre, tareaId: t.id })
                      }
                      accessibilityRole="radio"
                      accessibilityState={{ selected: activa }}
                    >
                      <Text
                        style={[styles.chipTexto, activa && styles.chipTextoActivo]}
                        numberOfLines={1}
                      >
                        {t.nombre}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}
        </>
      ) : null}

      {/* Controles */}
      <View style={styles.controles}>
        {!enCurso ? (
          <Boton titulo={`Empezar ${FASES[fase].titulo.toLowerCase()}`} onPress={() => empezar()} />
        ) : (
          <>
            <Boton titulo={corriendo ? "Pausar" : "Reanudar"} onPress={pausarOReanudar} />
            <Boton titulo="Dejar el bloque" variante="texto" onPress={confirmarCancelar} />
          </>
        )}
      </View>

      {/* Hoy */}
      <View style={styles.hoyCard}>
        <View style={styles.hoyFila}>
          <Ionicons name="flame-outline" size={18} color={CIAN} />
          <Text style={styles.hoyTitulo}>
            Hoy: {sesionesHoy.length} {sesionesHoy.length === 1 ? "bloque" : "bloques"} ·{" "}
            {minutosHoy} min
          </Text>
        </View>
        {sesionesHoy.length === 0 ? (
          <Text style={styles.hoyVacio}>
            Un bloque de 25 minutos sin distracciones rinde más que una tarde entera a medias.
          </Text>
        ) : (
          [...sesionesHoy].reverse().map((s) => (
            <Text key={s.id} style={styles.hoyItem}>
              {new Date(s.terminadaEn).toLocaleTimeString("es-CO", {
                hour: "numeric",
                minute: "2-digit",
              })}{" "}
              · {s.minutos} min{s.etiqueta ? ` · ${s.etiqueta}` : ""}
            </Text>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: espacio.lg, paddingBottom: 40 },

  aviso: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    borderWidth: 1,
    padding: espacio.lg,
    marginBottom: espacio.lg,
  },
  avisoTitulo: { ...tipo.titulo, color: colors.text },
  avisoTexto: { ...tipo.cuerpo, color: colors.textSecondary, marginVertical: espacio.sm },

  relojCaja: { alignItems: "center", marginVertical: espacio.xl },
  reloj: {
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
  faseTexto: { ...tipo.etiqueta, color: colors.textSecondary, textTransform: "uppercase" },
  tiempo: {
    fontSize: 56,
    fontWeight: "700",
    color: colors.text,
    fontVariant: ["tabular-nums"],
    marginVertical: espacio.xs,
  },
  etiquetaReloj: { ...tipo.pie, color: colors.textSecondary, maxWidth: 180, textAlign: "center" },
  pista: {
    width: 240,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.input,
    overflow: "hidden",
    marginTop: espacio.lg,
  },
  relleno: { height: "100%" },

  label: { color: colors.textSecondary, fontSize: 13, marginBottom: espacio.sm },
  fila: { flexDirection: "row", flexWrap: "wrap", gap: espacio.sm, marginBottom: espacio.lg },
  chip: {
    minHeight: 40,
    maxWidth: "100%",
    paddingHorizontal: 14,
    borderRadius: radio.pastilla,
    backgroundColor: colors.input,
    justifyContent: "center",
  },
  chipTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
  chipTextoActivo: { color: colors.onPrimary },

  controles: { marginBottom: espacio.lg },

  hoyCard: { backgroundColor: colors.card, borderRadius: radio.tarjeta, padding: espacio.lg },
  hoyFila: { flexDirection: "row", alignItems: "center", gap: espacio.sm, marginBottom: espacio.sm },
  hoyTitulo: { ...tipo.subtitulo, color: colors.text },
  hoyVacio: { ...tipo.cuerpo, color: colors.textSecondary },
  hoyItem: { ...tipo.cuerpo, color: colors.textSecondary, marginTop: 4 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
