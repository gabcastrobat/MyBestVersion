import { Ionicons } from "@expo/vector-icons";
import { type Href, Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, TouchableOpacity, View } from "react-native";
import { PantallaCuenta } from "../src/components/PantallaCuenta";
import { AvisosJuego } from "../src/components/juego/AvisosJuego";
import { ejecutarCierre } from "../src/juego/cierre";
import { colors } from "../src/constants/colors";
import { useNotificationObserver } from "../src/hooks/useNotificationObserver";
import { pedirPermisos } from "../src/storage/notificaciones";
import { reprogramarAlarmas } from "../src/storage/programadorAlarmas";
import { SesionProvider, useSesion } from "../src/sync/sesion";

// Las 5 pestañas visibles, en el orden en que aparecen en la barra.
// Lo demás (Comida, Aventura, Plan, Gym, ...) se llega desde "Más".
const PESTANAS = [
  { name: "index", title: "Hoy", icon: "today-outline" },
  // La ruta se sigue llamando "rutinas" (las notificaciones guardadas apuntan ahí)
  { name: "rutinas", title: "Hábitos", icon: "repeat-outline" },
  { name: "tareas", title: "Tareas", icon: "checkmark-circle-outline" },
  { name: "calendario", title: "Calendario", icon: "calendar-outline" },
  { name: "mas", title: "Más", icon: "ellipsis-horizontal-circle-outline" },
] as const;

// Pantallas que existen pero NO salen en la barra (href: null).
// `atras: true` les agrega una flecha de volver en el encabezado.
// "entreno" (entreno en curso) no la lleva: no se debe abandonar por error.
const OCULTAS = [
  { name: "comida", title: "Comida", atras: true },
  { name: "aventura", title: "Aventura", atras: true },
  { name: "plan", title: "Mi plan", atras: true },
  { name: "gimnasio", title: "Gym", atras: true },
  { name: "alarmas", title: "Alarmas", atras: true },
  { name: "gastos", title: "Gastos", atras: true },
  { name: "armario", title: "Armario", atras: true },
  { name: "perfil", title: "Perfil", atras: true },
  { name: "entreno", title: "Entreno en curso", atras: false },
];

export default function RootLayout() {
  return (
    <SesionProvider>
      <StatusBar style="light" />
      <SegunSesion />
    </SesionProvider>
  );
}

// Sin cuenta no hay app: primero iniciar sesión (o crearla). Con sesión
// guardada se entra directo, aunque no haya internet.
function SegunSesion() {
  const { estado } = useSesion();
  if (estado === "cargando") {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }
  if (estado === "sin_sesion") return <PantallaCuenta />;
  return <AppPrincipal />;
}

function AppPrincipal() {
  useNotificationObserver();
  const router = useRouter();

  useEffect(() => {
    // Primero el permiso de notificaciones; después se vuelven a programar
    // las alarmas por si Android las perdió (ej: al actualizar la app).
    pedirPermisos().then(() =>
      reprogramarAlarmas().catch((e) =>
        console.log("Error programando alarmas:", e),
      ),
    );
  }, []);

  // Cierre del día del juego (daño por hábitos fallados, bonus). Corre después
  // de cada sincronización exitosa (al abrir la app y al volver a ella): así
  // evalúa el estado más reciente y nunca pisa el progreso guardado en la nube.
  const { ultimaSync } = useSesion();
  useEffect(() => {
    if (ultimaSync) ejecutarCierre();
  }, [ultimaSync]);

  // Si no hay historial (ej: se abrió desde una notificación) vuelve a "Más"
  function volver() {
    if (router.canGoBack()) router.back();
    // El cast evita el error de tipos mientras Expo no regenere las rutas tipadas
    else router.replace("/mas" as Href);
  }

  return (
    <>
    <Tabs
      screenOptions={{
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 12 },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
      }}
    >
      {PESTANAS.map((p) => (
        <Tabs.Screen
          key={p.name}
          name={p.name}
          options={{
            title: p.title,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={p.icon} size={size} color={color} />
            ),
          }}
        />
      ))}
      {OCULTAS.map((p) => (
        <Tabs.Screen
          key={p.name}
          name={p.name}
          options={{
            title: p.title,
            href: null,
            headerLeft: p.atras
              ? () => (
                  <TouchableOpacity
                    onPress={volver}
                    style={{ paddingHorizontal: 16, paddingVertical: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Volver"
                  >
                    <Ionicons name="arrow-back" size={22} color={colors.text} />
                  </TouchableOpacity>
                )
              : undefined,
          }}
        />
      ))}
    </Tabs>
    <AvisosJuego />
    </>
  );
}
