import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ActualizarApp } from "../src/components/ActualizarApp";
import { colors } from "../src/constants/colors.js";
import { espacio, radio, tipo } from "../src/constants/tema";

// Destinos que no tienen pestaña propia en la barra, agrupados por tema.
// Para agregar uno: la pantalla debe existir en app/ y estar en OCULTAS de _layout.
// `nuevo: true` muestra la etiqueta NUEVO hasta que la abras la primera vez.
const GRUPOS = [
  {
    titulo: "Organiza tu día",
    destinos: [
      {
        ruta: "/racha",
        icono: "flame-outline",
        titulo: "Racha y recordatorios",
        sub: "Tus días seguidos, avisos para no aflojar y widgets",
        nuevo: true,
      },
      {
        ruta: "/midia",
        icono: "sunny-outline",
        titulo: "Mi día",
        sub: "El guion de tu día: desayunar, tender la cama... con avisos",
        nuevo: true,
      },
      {
        ruta: "/listas",
        icono: "cart-outline",
        titulo: "Listas",
        sub: "Lo que hay que comprar o llevar, con recordatorio",
        nuevo: true,
      },
    ],
  },
  {
    titulo: "Cuerpo",
    destinos: [
      {
        ruta: "/comida",
        icono: "restaurant-outline",
        titulo: "Comida",
        sub: "Calorías con foto, macros, agua, ayuno y peso",
        nuevo: true,
      },
      {
        ruta: "/gimnasio",
        icono: "barbell-outline",
        titulo: "Gym",
        sub: "Rutinas de gimnasio y entrenos",
      },
      {
        ruta: "/armario",
        icono: "shirt-outline",
        titulo: "Armario",
        sub: "Tu outfit del día según el clima, tus colores y tu ánimo",
      },
      {
        ruta: "/cortes",
        icono: "cut-outline",
        titulo: "Cortes de pelo",
        sub: "La IA lee tu rostro y te muestra cómo te verías con otro corte",
        nuevo: true,
      },
    ],
  },
  {
    titulo: "Mente",
    destinos: [
      {
        ruta: "/bitacoras",
        icono: "book-outline",
        titulo: "Bitácoras",
        sub: "Tu diario: lo que pensaste, sentiste y aprendiste cada día",
        nuevo: true,
      },
      {
        ruta: "/notas",
        icono: "bulb-outline",
        titulo: "Notas e ideas",
        sub: "Lo suelto que no es diario: ideas, datos y cosas por retomar",
        nuevo: true,
      },
      {
        ruta: "/plan",
        icono: "trophy-outline",
        titulo: "Mi plan",
        sub: "Victorias rápidas y revisión de la semana",
      },
    ],
  },
  {
    titulo: "Herramientas",
    destinos: [
      {
        ruta: "/enfoque",
        icono: "timer-outline",
        titulo: "Enfoque",
        sub: "Bloques de concentración con descansos (Pomodoro)",
        nuevo: true,
      },
      {
        ruta: "/alarmas",
        icono: "alarm-outline",
        titulo: "Alarmas",
        sub: "Despertadores con desafío",
      },
      {
        ruta: "/gastos",
        icono: "wallet-outline",
        titulo: "Gastos",
        sub: "Ingresos, gastos y bolsillos para separar plata",
        nuevo: true,
      },
    ],
  },
  {
    titulo: "Tú",
    destinos: [
      {
        ruta: "/personaje",
        icono: "shield-half-outline",
        titulo: "Personaje",
        sub: "Nivel, vida, oro, tienda de recompensas y logros",
        nuevo: true,
      },
      {
        ruta: "/perfil",
        icono: "person-outline",
        titulo: "Perfil",
        sub: "Tus datos, tu foto y tu cuenta",
      },
      {
        ruta: "/seguridad",
        icono: "shield-checkmark-outline",
        titulo: "Privacidad y seguridad",
        sub: "Tus autorizaciones, tus derechos y la actividad de tu cuenta",
        nuevo: true,
      },
    ],
  },
];

// Rutas ya visitadas (para apagar el NUEVO). Es una preferencia de este
// teléfono: no se sincroniza.
const K_VISTOS = "mas_vistos";

export default function MasScreen() {
  const router = useRouter();
  const [vistos, setVistos] = useState(null); // null = cargando (sin NUEVO)

  useEffect(() => {
    AsyncStorage.getItem(K_VISTOS)
      .then((raw) => setVistos(raw ? JSON.parse(raw) : []))
      .catch(() => setVistos([]));
  }, []);

  function abrir(d) {
    if (d.nuevo && vistos && !vistos.includes(d.ruta)) {
      const nuevos = [...vistos, d.ruta];
      setVistos(nuevos);
      AsyncStorage.setItem(K_VISTOS, JSON.stringify(nuevos)).catch(() => {});
    }
    router.push(d.ruta);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {GRUPOS.map((g) => (
        <View key={g.titulo} style={styles.grupo}>
          <Text style={styles.grupoTitulo}>{g.titulo}</Text>
          <View style={styles.grupoCaja}>
            {g.destinos.map((d, i) => {
              const esNuevo = d.nuevo && vistos !== null && !vistos.includes(d.ruta);
              return (
                <TouchableOpacity
                  key={d.ruta}
                  style={[styles.fila, i > 0 && styles.filaSeparada]}
                  onPress={() => abrir(d)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.titulo}${esNuevo ? ", nuevo" : ""}. ${d.sub}`}
                >
                  <View style={styles.iconBox}>
                    <Ionicons name={d.icono} size={22} color={colors.text} />
                  </View>
                  <View style={styles.info}>
                    <View style={styles.tituloFila}>
                      <Text style={styles.titulo}>{d.titulo}</Text>
                      {esNuevo ? (
                        <View style={styles.nuevo}>
                          <Text style={styles.nuevoTexto}>NUEVO</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.sub}>{d.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
      <View style={styles.grupo}>
        <Text style={styles.grupoTitulo}>App</Text>
        <View style={styles.grupoCaja}>
          <ActualizarApp />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: espacio.lg, paddingBottom: 40 },
  grupo: { marginBottom: espacio.xl },
  grupoTitulo: {
    ...tipo.etiqueta,
    color: colors.textSecondary,
    textTransform: "uppercase",
    marginBottom: espacio.sm,
    marginLeft: espacio.xs,
  },
  grupoCaja: {
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    overflow: "hidden",
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    minHeight: 64,
  },
  filaSeparada: { borderTopWidth: 1, borderTopColor: colors.border },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1 },
  titulo: { ...tipo.subtitulo, color: colors.text },
  tituloFila: { flexDirection: "row", alignItems: "center", gap: espacio.sm },
  nuevo: {
    backgroundColor: colors.accent,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  nuevoTexto: { color: colors.onAccent, fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  sub: { ...tipo.pie, color: colors.textSecondary, marginTop: 2 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
