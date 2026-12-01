import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useState } from "react";
import {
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
import { TarjetaJugador } from "../src/components/juego/TarjetaJugador";
import { colors } from "../src/constants/colors";
import { useJuego } from "../src/hooks/useJuego";
import { ARTICULOS, LOGROS } from "../src/juego/reglas";

// Aventura: tu personaje (el cuy), la tienda, tus recompensas y logros.
// Inspirado en la gamificación de Habitica: completar cosas da XP y oro;
// los hábitos diarios que se te pasan quitan salud.

const cuyPorSalud = (salud) =>
  salud >= 35
    ? require("../assets/images/cuy/boxeando.jpg")
    : salud >= 15
      ? require("../assets/images/cuy/pesas.jpg")
      : require("../assets/images/cuy/agua.jpg");

export default function AventuraScreen() {
  const { juego, comprar, canjear, crearRecompensa, eliminarRecompensa, cambiarDescanso } =
    useJuego();
  const [nueva, setNueva] = useState(null); // { nombre, costo } mientras se crea
  const [error, setError] = useState("");

  if (!juego) return <View style={styles.container} />;

  async function intentar(accion, exito) {
    try {
      await accion();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (exito) Alert.alert("¡Listo!", exito);
    } catch (e) {
      Alert.alert("No se pudo", e.message);
    }
  }

  async function guardarNueva() {
    try {
      await crearRecompensa(nueva);
      setNueva(null);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  const desbloqueados = LOGROS.filter((l) => juego.logros?.[l.id]).length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.heroe}>
        <Image source={cuyPorSalud(juego.salud)} style={styles.cuy} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroeTitulo}>Tu cuy</Text>
          <Text style={styles.heroeTexto}>
            Gana XP y oro completando hábitos, tareas, entrenos y registrando tu comida. Si un
            hábito diario se te pasa, el cuy pierde salud.
          </Text>
        </View>
      </View>

      <TarjetaJugador juego={juego} />

      {/* Modo descanso (la "posada" de Habitica) */}
      <View style={styles.fila}>
        <Ionicons name="bed-outline" size={22} color={colors.info} />
        <View style={{ flex: 1 }}>
          <Text style={styles.filaTitulo}>Modo descanso</Text>
          <Text style={styles.filaSub}>
            ¿Vacaciones o enfermo? Pausa el daño. Tus hábitos siguen dando XP.
          </Text>
        </View>
        <Switch
          value={!!juego.descanso}
          onValueChange={(v) => cambiarDescanso(v)}
          trackColor={{ true: colors.info }}
          accessibilityLabel="Modo descanso"
        />
      </View>

      <Text style={styles.seccion}>Tienda</Text>
      {Object.values(ARTICULOS).map((a) => (
        <View key={a.id} style={styles.fila}>
          <Ionicons name={a.icono} size={22} color={colors.text} />
          <View style={{ flex: 1 }}>
            <Text style={styles.filaTitulo}>
              {a.nombre}
              {a.id === "protector" && juego.inventario?.protector
                ? `  ·  tienes ${juego.inventario.protector}`
                : ""}
            </Text>
            <Text style={styles.filaSub}>{a.descripcion}</Text>
          </View>
          <BotonPrecio costo={a.costo} alcanza={juego.oro >= a.costo} onPress={() => intentar(() => comprar(a.id))} />
        </View>
      ))}

      <View style={styles.seccionFila}>
        <Text style={styles.seccion}>Mis recompensas</Text>
        <TouchableOpacity
          onPress={() => setNueva({ nombre: "", costo: "20" })}
          style={styles.mas}
          accessibilityRole="button"
          accessibilityLabel="Crear recompensa"
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>
      {juego.recompensas.length === 0 ? (
        <Text style={styles.vacio}>
          Ponle precio a tus gustos: «Un capítulo de serie» por 20 de oro, «Postre» por 40… y
          gástalo con orgullo.
        </Text>
      ) : (
        juego.recompensas.map((r) => (
          <TouchableOpacity
            key={r.id}
            style={styles.fila}
            onLongPress={() =>
              Alert.alert("Eliminar recompensa", `¿Eliminar "${r.nombre}"?`, [
                { text: "Cancelar", style: "cancel" },
                { text: "Eliminar", style: "destructive", onPress: () => eliminarRecompensa(r.id) },
              ])
            }
            activeOpacity={0.9}
            accessibilityHint="Mantén presionado para eliminar"
          >
            <Ionicons name="gift-outline" size={22} color={colors.text} />
            <Text style={[styles.filaTitulo, { flex: 1 }]}>{r.nombre}</Text>
            <BotonPrecio
              costo={r.costo}
              alcanza={juego.oro >= r.costo}
              onPress={() => intentar(() => canjear(r.id), `Disfruta: ${r.nombre} 🎉`)}
            />
          </TouchableOpacity>
        ))
      )}

      <Text style={styles.seccion}>
        Logros · {desbloqueados}/{LOGROS.length}
      </Text>
      <View style={styles.logros}>
        {LOGROS.map((l) => {
          const ok = !!juego.logros?.[l.id];
          return (
            <View
              key={l.id}
              style={[styles.logro, !ok && styles.logroBloqueado]}
              accessible
              accessibilityLabel={`${l.titulo}: ${l.desc}. ${ok ? "Desbloqueado" : "Bloqueado"}`}
            >
              <Ionicons name={ok ? l.icono : "lock-closed-outline"} size={22} color={ok ? colors.oro : colors.textMuted} />
              <Text style={styles.logroTitulo} numberOfLines={1}>
                {l.titulo}
              </Text>
              <Text style={styles.logroDesc} numberOfLines={2}>
                {l.desc}
              </Text>
            </View>
          );
        })}
      </View>

      <Text style={styles.seccion}>Últimos movimientos</Text>
      {juego.registro.length === 0 ? (
        <Text style={styles.vacio}>Marca un hábito o una tarea para empezar.</Text>
      ) : (
        juego.registro.slice(0, 15).map((m, i) => (
          <View key={`${m.en}-${i}`} style={styles.mov}>
            <Text style={styles.movTexto} numberOfLines={1}>
              {m.texto}
            </Text>
            <Text style={styles.movValores}>
              {[
                m.xp ? `${m.xp > 0 ? "+" : ""}${m.xp} XP` : null,
                m.oro ? `${m.oro > 0 ? "+" : ""}${Math.round(m.oro * 10) / 10} oro` : null,
                m.salud ? `${m.salud} salud` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        ))
      )}

      <Text style={styles.seccion}>¿Cómo funciona?</Text>
      <Text style={styles.ayuda}>
        • Cada cosa que completas da XP y oro según su dificultad: tareas Alta valen el doble que
        Baja, los hábitos ancla más que los normales y la versión mínima la mitad.{"\n"}• Un hábito
        que haces siempre rinde un poco menos cada vez; uno que retomas después de fallar, más.
        {"\n"}• Tus rachas suman oro extra.{"\n"}• A veces cae un golpe crítico: 50% más.{"\n"}• Cada
        hábito diario que no marcas quita salud al día siguiente. Al subir de nivel te curas.
        {"\n"}• Si la salud llega a 0, bajas un nivel y pierdes tu oro.{"\n"}• La comida nunca
        quita: registrar suma, y los días dentro de tu meta de calorías dan bonus.
      </Text>

      <BottomSheet visible={!!nueva} onClose={() => setNueva(null)} titulo="Nueva recompensa">
        {nueva ? (
          <>
            <Campo
              label="¿Qué te vas a regalar?"
              value={nueva.nombre}
              onChangeText={(nombre) => setNueva({ ...nueva, nombre })}
              placeholder="Ej: Un capítulo de mi serie"
              maxLength={60}
            />
            <Campo
              label="Costo en oro"
              value={nueva.costo}
              onChangeText={(costo) => setNueva({ ...nueva, costo: costo.replace(/\D/g, "") })}
              keyboardType="number-pad"
              maxLength={4}
              error={error}
            />
            <Boton titulo="Crear" onPress={guardarNueva} />
            <Boton titulo="Cancelar" variante="texto" onPress={() => setNueva(null)} />
          </>
        ) : null}
      </BottomSheet>
    </ScrollView>
  );
}

function BotonPrecio({ costo, alcanza, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.precio, !alcanza && styles.precioNo]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Comprar por ${costo} de oro`}
    >
      <Ionicons name="cash" size={14} color={alcanza ? colors.onPrimary : colors.textMuted} />
      <Text style={[styles.precioTexto, !alcanza && { color: colors.textMuted }]}>{costo}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  heroe: { flexDirection: "row", gap: 14, alignItems: "center", marginBottom: 16 },
  cuy: { width: 72, height: 72, borderRadius: 18 },
  heroeTitulo: { color: colors.text, fontSize: 20, fontWeight: "800" },
  heroeTexto: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 4 },
  seccion: { color: colors.text, fontSize: 17, fontWeight: "700", marginTop: 18, marginBottom: 10 },
  seccionFila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  mas: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    minHeight: 60,
  },
  filaTitulo: { color: colors.text, fontSize: 15, fontWeight: "600" },
  filaSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  precio: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.oro,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 40,
  },
  precioNo: { backgroundColor: colors.input },
  precioTexto: { color: colors.onPrimary, fontWeight: "800" },
  vacio: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  logros: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  logro: {
    width: "31.5%",
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 10,
    alignItems: "center",
    gap: 4,
    minHeight: 108,
  },
  logroBloqueado: { opacity: 0.55 },
  logroTitulo: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center" },
  logroDesc: { color: colors.textSecondary, fontSize: 10, textAlign: "center" },
  mov: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  movTexto: { color: colors.text, fontSize: 13, flex: 1 },
  movValores: { color: colors.textSecondary, fontSize: 12 },
  ayuda: { color: colors.textSecondary, fontSize: 13, lineHeight: 21 },
});
