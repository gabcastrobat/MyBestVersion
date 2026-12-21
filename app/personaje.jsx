import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Boton } from "../src/components/Boton";
import { BottomSheet } from "../src/components/BottomSheet";
import { Campo } from "../src/components/Campo";
import { Chips } from "../src/components/Chips";
import {
  BarraStat,
  COLORES_JUEGO,
  ICONO_ORO,
} from "../src/components/juego/BarraStat";
import { colors } from "../src/constants/colors";
import { TarjetaJefe } from "../src/components/juego/TarjetaJefe";
import { usePersonaje } from "../src/hooks/usePersonaje";
import { PREMIO_JEFE } from "../src/juego/jefe";
import { LOGROS } from "../src/juego/logros";
import {
  DANO,
  POCION,
  RECOMPENSAS,
  titulo,
  TOPE_DIARIO,
  xpParaSubir,
} from "../src/juego/reglas";

const AVATAR = require("../assets/images/cuy/boxeando.jpg");

const PESTANAS = [
  { valor: "tienda", texto: "Tienda", icono: "storefront-outline" },
  { valor: "logros", texto: "Logros", icono: "ribbon-outline" },
  { valor: "historial", texto: "Historial", icono: "time-outline" },
  { valor: "reglas", texto: "Cómo funciona", icono: "help-circle-outline" },
];

const ICONOS_RECOMPENSA = [
  "gift-outline",
  "tv-outline",
  "game-controller-outline",
  "ice-cream-outline",
  "pizza-outline",
  "cafe-outline",
  "bed-outline",
  "cart-outline",
  "musical-notes-outline",
  "airplane-outline",
];

export default function PersonajeScreen() {
  const {
    personaje,
    cargando,
    cierre,
    cerrarAvisoCierre,
    canjear,
    crearRecompensa,
    editarRecompensa,
    eliminarRecompensa,
    cambiarDescanso,
  } = usePersonaje();
  const [pestana, setPestana] = useState("tienda");
  // null = cerrado; {} = nueva; { id, ... } = editando
  const [editando, setEditando] = useState(null);

  if (cargando) {
    return (
      <View style={[styles.container, styles.centro]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const { nivel, xp, hp, hpMax, oro, racha, mejorRacha, contadores } =
    personaje;
  const desbloqueados = LOGROS.filter((l) => personaje.logros[l.id]).length;

  function confirmarCanje(rec) {
    if (oro < rec.costo) {
      Alert.alert(
        "Te falta oro",
        `Necesitas ${rec.costo - oro} de oro más para "${rec.nombre}". ¡Sigue cumpliendo!`,
      );
      return;
    }
    Alert.alert(
      "Canjear recompensa",
      `¿Gastar ${rec.costo} de oro en "${rec.nombre}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Canjear",
          onPress: () =>
            canjear(rec.id).catch((e) => Alert.alert("No se pudo", e.message)),
        },
      ],
    );
  }

  function menuRecompensa(rec) {
    Alert.alert(rec.nombre, undefined, [
      { text: "Editar", onPress: () => setEditando(rec) },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () => eliminarRecompensa(rec.id),
      },
      { text: "Cancelar", style: "cancel" },
    ]);
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Ficha del personaje */}
        <View style={styles.ficha}>
          <View style={styles.fichaTop}>
            <Image source={AVATAR} style={styles.avatar} contentFit="cover" />
            <View style={styles.fichaInfo}>
              <Text style={styles.nivelTexto}>Nivel {nivel}</Text>
              <Text style={styles.tituloTexto}>{titulo(nivel)}</Text>
              <View style={styles.oroFila}>
                <Ionicons
                  name={ICONO_ORO}
                  size={16}
                  color={COLORES_JUEGO.oro}
                />
                <Text style={styles.oroTexto}>{oro} oro</Text>
              </View>
            </View>
          </View>
          <BarraStat
            icono="heart"
            etiqueta="Vida"
            valor={hp}
            max={hpMax}
            color={COLORES_JUEGO.hp}
          />
          <BarraStat
            icono="star"
            etiqueta="Experiencia"
            valor={xp}
            max={xpParaSubir(nivel)}
            color={COLORES_JUEGO.xp}
          />
          <View style={styles.stats}>
            <Stat valor={`🔥 ${racha}`} label="Racha" />
            <Stat valor={mejorRacha} label="Mejor racha" />
            <Stat valor={contadores.habitos} label="Hábitos" />
            <Stat valor={contadores.comidas} label="Comidas" />
          </View>
          <View style={styles.descanso}>
            <Ionicons
              name="bed-outline"
              size={20}
              color={personaje.descanso ? COLORES_JUEGO.nivel : colors.textSecondary}
            />
            <View style={styles.descansoInfo}>
              <Text style={styles.descansoTitulo}>Modo descanso</Text>
              <Text style={styles.descansoTexto}>
                {personaje.descanso
                  ? "Activo: los hábitos que no hagas no te quitan vida."
                  : "Para días de enfermedad o viaje: pausa la pérdida de vida."}
              </Text>
            </View>
            <Switch
              value={!!personaje.descanso}
              onValueChange={(v) =>
                cambiarDescanso(v).catch((e) =>
                  Alert.alert("No se pudo", e.message),
                )
              }
              trackColor={{ true: COLORES_JUEGO.nivel }}
              accessibilityLabel="Modo descanso"
            />
          </View>
        </View>

        {/* Resumen del cierre: qué te quitó vida */}
        {cierre ? (
          <View style={styles.cierre}>
            <View style={styles.cierreTop}>
              <Ionicons
                name="heart-dislike-outline"
                size={18}
                color={COLORES_JUEGO.hp}
              />
              <Text style={styles.cierreTitulo}>Mientras no estabas</Text>
              <TouchableOpacity
                onPress={cerrarAvisoCierre}
                accessibilityLabel="Cerrar aviso"
                style={styles.cerrarX}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {cierre.dias
              .filter((d) => d.dano > 0)
              .map((d) => (
                <Text key={d.fecha} style={styles.cierreTexto}>
                  {d.fecha}: −{d.dano} vida ({d.fallados.join(", ")})
                </Text>
              ))}
          </View>
        ) : null}

        <TarjetaJefe personaje={personaje} />

        <Chips
          opciones={PESTANAS}
          valor={pestana}
          onCambiar={setPestana}
          color={COLORES_JUEGO.nivel}
        />

        {pestana === "tienda" && (
          <View>
            <Text style={styles.ayuda}>
              Gasta el oro que ganas cumpliendo en premios que tú eliges. Darte
              el gusto cuando te lo ganaste es parte del hábito.
            </Text>
            <FilaRecompensa
              rec={POCION}
              sub={`Recupera ${POCION.cura} de vida`}
              alcanza={oro >= POCION.costo && hp < hpMax}
              onCanjear={() =>
                hp >= hpMax
                  ? Alert.alert("Vida llena", "No necesitas la poción ahora.")
                  : confirmarCanje(POCION)
              }
            />
            {personaje.tienda.map((r) => (
              <FilaRecompensa
                key={r.id}
                rec={r}
                alcanza={oro >= r.costo}
                onCanjear={() => confirmarCanje(r)}
                onMenu={() => menuRecompensa(r)}
              />
            ))}
            <Boton
              titulo="+ Nueva recompensa"
              onPress={() => setEditando({})}
              style={styles.botonNueva}
            />
            {personaje.canjes.length > 0 ? (
              <>
                <Text style={styles.subtitulo}>Últimos canjes</Text>
                {personaje.canjes.slice(0, 5).map((c) => (
                  <Text key={c.id} style={styles.canje}>
                    {new Date(c.fecha).toLocaleDateString("es-CO")} · {c.nombre}{" "}
                    · −{c.costo} oro
                  </Text>
                ))}
              </>
            ) : null}
          </View>
        )}

        {pestana === "logros" && (
          <View>
            <Text style={styles.ayuda}>
              {desbloqueados} de {LOGROS.length} desbloqueados
            </Text>
            <View style={styles.logros}>
              {LOGROS.map((l) => {
                const fecha = personaje.logros[l.id];
                return (
                  <View
                    key={l.id}
                    style={[styles.logro, !fecha && styles.logroBloqueado]}
                    accessible
                    accessibilityLabel={`${l.nombre}: ${l.desc}. ${fecha ? "Desbloqueado" : "Bloqueado"}`}
                  >
                    <Ionicons
                      name={fecha ? l.icono : "lock-closed-outline"}
                      size={26}
                      color={fecha ? COLORES_JUEGO.xp : colors.textMuted}
                    />
                    <Text style={styles.logroNombre}>{l.nombre}</Text>
                    <Text style={styles.logroDesc}>{l.desc}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {pestana === "historial" && (
          <View>
            {personaje.historial.length === 0 ? (
              <Text style={styles.ayuda}>
                Todavía no hay movimientos. Marca un hábito para empezar.
              </Text>
            ) : (
              personaje.historial.map((h) => (
                <View key={h.id} style={styles.mov}>
                  <View style={styles.movInfo}>
                    <Text style={styles.movTexto} numberOfLines={2}>
                      {h.texto}
                    </Text>
                    <Text style={styles.movFecha}>
                      {new Date(h.fecha).toLocaleString("es-CO", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </Text>
                  </View>
                  <Text style={styles.movValores}>
                    {[
                      h.xp ? `${h.xp > 0 ? "+" : ""}${h.xp} XP` : null,
                      h.oro ? `${h.oro > 0 ? "+" : ""}${h.oro} oro` : null,
                      h.hp ? `${h.hp > 0 ? "+" : ""}${h.hp} vida` : null,
                    ]
                      .filter(Boolean)
                      .join("\n")}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}

        {pestana === "reglas" && (
          <View style={styles.reglas}>
            <Regla
              icono="star"
              color={COLORES_JUEGO.xp}
              texto={`Hábito hecho: +${RECOMPENSAS.habito_completo.xp} XP y +${RECOMPENSAS.habito_completo.oro} oro. Versión mínima: la mitad. La racha del hábito suma hasta +50 %.`}
            />
            <Regla
              icono="checkmark-done"
              color={COLORES_JUEGO.xp}
              texto={`Tareas: Alta +${RECOMPENSAS.tarea_Alta.xp} XP, Media +${RECOMPENSAS.tarea_Media.xp}, Baja +${RECOMPENSAS.tarea_Baja.xp} (hasta ${TOPE_DIARIO.tarea} tareas con premio al día). Entreno terminado en el gym: +${RECOMPENSAS.entreno.xp} XP.`}
            />
            <Regla
              icono="book"
              color={COLORES_JUEGO.xp}
              texto={`Escribir en tu bitácora +${RECOMPENSAS.bitacora.xp} XP (una vez al día). Tachar una victoria rápida +${RECOMPENSAS.victoria.xp} XP (hasta ${TOPE_DIARIO.victoria} al día). Bloque de enfoque terminado +${RECOMPENSAS.enfoque.xp} XP (hasta ${TOPE_DIARIO.enfoque} al día).`}
            />
            <Regla
              icono="restaurant"
              color={COLORES_JUEGO.xp}
              texto={`Comida registrada +${RECOMPENSAS.comida.xp} XP (hasta 6 al día), meta de agua +${RECOMPENSAS.agua_meta.xp}, ayuno completado +${RECOMPENSAS.ayuno.xp}.`}
            />
            <Regla
              icono="heart-dislike"
              color={COLORES_JUEGO.hp}
              texto={`Cada hábito DIARIO que no haces te quita ${DANO.normal} de vida (${DANO.ancla} si es ancla). Los de días fijos solo cuentan esos días. Se revisa al abrir la app al día siguiente. Los de "x veces por semana" no quitan vida.`}
            />
            <Regla
              icono="bed"
              color={COLORES_JUEGO.nivel}
              texto="Modo descanso: mientras está activo no pierdes vida. Cuenta desde el día en que lo prendes; los días anteriores ya se revisaron."
            />
            <Regla
              icono="skull"
              color={COLORES_JUEGO.hp}
              texto="Si la vida llega a 0 no pierdes el nivel: pierdes la mitad del oro y la XP del nivel, y vuelves con la vida llena."
            />
            <Regla
              icono="arrow-up-circle"
              color={COLORES_JUEGO.nivel}
              texto="Subir de nivel llena tu vida. Comer nunca quita vida: registrar es para entenderte, no para castigarte."
            />
            <Regla
              icono="trophy"
              color={COLORES_JUEGO.oro}
              texto={`Jefe de la semana: cada lunes llega uno nuevo y cada punto de XP le quita uno de vida. Si lo vences antes del domingo: +${PREMIO_JEFE.xp} XP y +${PREMIO_JEFE.oro} oro. Si se escapa no pierdes nada.`}
            />
          </View>
        )}
      </ScrollView>

      <EditorRecompensa
        key={editando?.id ?? (editando ? "nueva" : "cerrado")}
        recompensa={editando}
        onCerrar={() => setEditando(null)}
        onGuardar={async (datos) => {
          if (editando?.id) await editarRecompensa(editando.id, datos);
          else await crearRecompensa(datos);
          setEditando(null);
        }}
      />
    </View>
  );
}

function Stat({ valor, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValor}>{valor}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Regla({ icono, color, texto }) {
  return (
    <View style={styles.regla}>
      <Ionicons name={icono} size={18} color={color} />
      <Text style={styles.reglaTexto}>{texto}</Text>
    </View>
  );
}

function FilaRecompensa({ rec, sub, alcanza, onCanjear, onMenu }) {
  return (
    <View style={styles.rec}>
      <View style={styles.recIcono}>
        <Ionicons name={rec.icono} size={20} color={colors.text} />
      </View>
      <View style={styles.recInfo}>
        <Text style={styles.recNombre}>{rec.nombre}</Text>
        {sub ? <Text style={styles.recSub}>{sub}</Text> : null}
      </View>
      {onMenu ? (
        <TouchableOpacity
          onPress={onMenu}
          style={styles.recMenu}
          accessibilityLabel={`Opciones de ${rec.nombre}`}
        >
          <Ionicons
            name="ellipsis-vertical"
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        style={[styles.recPrecio, !alcanza && styles.recPrecioOff]}
        onPress={onCanjear}
        accessibilityRole="button"
        accessibilityLabel={`Canjear ${rec.nombre} por ${rec.costo} de oro`}
      >
        <Ionicons
          name={ICONO_ORO}
          size={14}
          color={alcanza ? "#111" : colors.textMuted}
        />
        <Text
          style={[
            styles.recPrecioTexto,
            !alcanza && { color: colors.textMuted },
          ]}
        >
          {rec.costo}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function EditorRecompensa({ recompensa, onCerrar, onGuardar }) {
  const [nombre, setNombre] = useState(recompensa?.nombre ?? "");
  const [costo, setCosto] = useState(
    recompensa?.costo ? String(recompensa.costo) : "",
  );
  const [icono, setIcono] = useState(recompensa?.icono ?? "gift-outline");
  const [error, setError] = useState("");

  async function guardar() {
    try {
      await onGuardar({ nombre, costo, icono });
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <BottomSheet
      visible={!!recompensa}
      onClose={onCerrar}
      titulo={recompensa?.id ? "Editar recompensa" : "Nueva recompensa"}
      style={{ maxHeight: "85%" }}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <Campo
          label="¿Qué te vas a regalar?"
          placeholder="Ej: pedir domicilio"
          value={nombre}
          onChangeText={setNombre}
          maxLength={60}
        />
        <Campo
          label="Costo en oro"
          placeholder="Ej: 30"
          value={costo}
          onChangeText={setCosto}
          keyboardType="number-pad"
          error={error}
        />
        <Text style={styles.labelIconos}>Icono</Text>
        <View style={styles.iconos}>
          {ICONOS_RECOMPENSA.map((i) => (
            <TouchableOpacity
              key={i}
              onPress={() => setIcono(i)}
              style={[styles.iconoOpcion, icono === i && styles.iconoActivo]}
              accessibilityRole="radio"
              accessibilityState={{ selected: icono === i }}
              accessibilityLabel={i.replace("-outline", "")}
            >
              <Ionicons
                name={i}
                size={20}
                color={icono === i ? COLORES_JUEGO.nivel : colors.textSecondary}
              />
            </TouchableOpacity>
          ))}
        </View>
        <Boton titulo="Guardar" onPress={guardar} />
        <Boton titulo="Cancelar" variante="texto" onPress={onCerrar} />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centro: { justifyContent: "center", alignItems: "center" },
  content: { padding: 16, paddingBottom: 48 },
  ficha: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  fichaTop: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    marginBottom: 14,
  },
  avatar: { width: 76, height: 76, borderRadius: 18 },
  fichaInfo: { flex: 1 },
  nivelTexto: { color: COLORES_JUEGO.nivel, fontSize: 13, fontWeight: "700" },
  tituloTexto: { color: colors.text, fontSize: 22, fontWeight: "800" },
  oroFila: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  oroTexto: { color: COLORES_JUEGO.oro, fontWeight: "700", fontSize: 15 },
  stats: { flexDirection: "row", marginTop: 6 },
  stat: { flex: 1, alignItems: "center" },
  statValor: { color: colors.text, fontSize: 16, fontWeight: "700" },
  statLabel: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  descanso: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  descansoInfo: { flex: 1 },
  descansoTitulo: { color: colors.text, fontWeight: "700" },
  descansoTexto: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  cierre: {
    backgroundColor: COLORES_JUEGO.hp + "18",
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  cierreTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  cierreTitulo: { flex: 1, color: colors.text, fontWeight: "700" },
  cerrarX: { padding: 6 },
  cierreTexto: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  ayuda: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  subtitulo: {
    color: colors.text,
    fontWeight: "600",
    fontSize: 15,
    marginTop: 16,
    marginBottom: 8,
  },
  canje: { color: colors.textSecondary, fontSize: 12, marginBottom: 4 },
  rec: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    minHeight: 60,
  },
  recIcono: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  recInfo: { flex: 1 },
  recNombre: { color: colors.text, fontSize: 15, fontWeight: "500" },
  recSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  recMenu: { padding: 10 },
  recPrecio: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORES_JUEGO.oro,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 40,
  },
  recPrecioOff: { backgroundColor: colors.input },
  recPrecioTexto: { color: "#111", fontWeight: "800" },
  botonNueva: { marginTop: 8 },
  logros: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  logro: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
    gap: 4,
  },
  logroBloqueado: { opacity: 0.55 },
  logroNombre: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
    textAlign: "center",
  },
  logroDesc: { color: colors.textSecondary, fontSize: 11, textAlign: "center" },
  mov: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  movInfo: { flex: 1 },
  movTexto: { color: colors.text, fontSize: 14 },
  movFecha: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  movValores: { color: colors.textSecondary, fontSize: 12, textAlign: "right" },
  reglas: { gap: 12 },
  regla: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
  },
  reglaTexto: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  labelIconos: { color: colors.textSecondary, fontSize: 13, marginBottom: 8 },
  iconos: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  iconoOpcion: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  iconoActivo: { borderColor: COLORES_JUEGO.nivel },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
