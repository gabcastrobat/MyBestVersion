import { Ionicons } from "@expo/vector-icons";
import { type Href, Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, TouchableOpacity, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AvisosJuego } from "../src/components/juego/AvisosJuego";
import { BloqueoApp } from "../src/components/BloqueoApp";
import { PantallaAutorizacion } from "../src/components/PantallaAutorizacion";
import { PantallaCuenta } from "../src/components/PantallaCuenta";
import { colors } from "../src/constants/colors";
import { useNotificationObserver } from "../src/hooks/useNotificationObserver";
import { refrescarRacha, vigilarRacha } from "../src/racha/refrescar";
import { pedirPermisos } from "../src/storage/notificaciones";
import { reprogramarAlarmas } from "../src/storage/programadorAlarmas";
import { reprogramarRecordatorioBitacora } from "../src/storage/recordatorioBitacora";
import { aplicarFijos } from "../src/storage/billetera";
import { reprogramarRecordatoriosFijos } from "../src/storage/recordatoriosFijos";
import { reprogramarOrganizar } from "../src/storage/recordatoriosOrganizar";
import { SesionProvider, useSesion, useVersionDatos } from "../src/sync/sesion";

// Red de seguridad: si algo revienta fuera de una pantalla (o en una que no
// tiene el suyo), se ve un aviso con "Reintentar" en vez de cerrarse la app.
// Cada pantalla de app/ exporta el mismo, así el error se queda en ella.
export { ErrorBoundary } from "../src/components/PantallaError";

// Las 5 pestañas visibles, en el orden en que aparecen en la barra.
// Lo demás (Mi día, Listas, Bitácoras, Comida, Personaje, Plan, Gym, Alarmas, Gastos, Armario, Cortes,
// Perfil) se llega desde "Más" (Personaje también desde la tarjeta de Hoy).
// `sinBarra`: la pantalla dibuja su propio encabezado (Hoy tiene el saludo).
const PESTANAS = [
  { name: "index", title: "Hoy", icon: "today-outline", sinBarra: true },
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
  { name: "midia", title: "Mi día", atras: true },
  { name: "listas", title: "Listas", atras: true },
  { name: "bitacoras", title: "Bitácoras", atras: true },
  { name: "notas", title: "Notas e ideas", atras: true },
  { name: "comida", title: "Comida", atras: true },
  { name: "personaje", title: "Personaje", atras: true },
  { name: "plan", title: "Mi plan", atras: true },
  { name: "gimnasio", title: "Gym", atras: true },
  { name: "alarmas", title: "Alarmas", atras: true },
  { name: "gastos", title: "Gastos", atras: true },
  { name: "enfoque", title: "Enfoque", atras: true },
  { name: "armario", title: "Armario", atras: true },
  { name: "cortes", title: "Cortes de pelo", atras: true },
  { name: "perfil", title: "Perfil", atras: true },
  { name: "seguridad", title: "Privacidad y seguridad", atras: true },
  { name: "racha", title: "Racha", atras: true },
  { name: "entreno", title: "Entreno en curso", atras: false },
  // Vuelta de Google Calendar: se va sola al calendario
  { name: "google-conectado", title: "Google Calendar", atras: false },
];

export default function RootLayout() {
  return (
    // Raíz de gestos: la necesitan los gestos de deslizar (ej: borrar tareas)
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SesionProvider>
        <StatusBar style="light" />
        <SegunSesion />
      </SesionProvider>
    </GestureHandlerRootView>
  );
}

// Sin cuenta no hay app: primero iniciar sesión (o crearla). Con sesión
// guardada se entra directo, aunque no haya internet.
function SegunSesion() {
  const { estado, necesitaAutorizacion } = useSesion();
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
  // Sin autorización de datos (Ley 1581) no se entra a la app: se pide
  // primero. Va dentro del bloqueo con huella, para que nadie más la acepte.
  return (
    <BloqueoApp>
      {necesitaAutorizacion ? <PantallaAutorizacion /> : <AppPrincipal />}
    </BloqueoApp>
  );
}

function AppPrincipal() {
  useNotificationObserver();
  const router = useRouter();
  const versionDatos = useVersionDatos();

  // Recordatorio de bitácora: se reprograma al abrir la app (corre la ventana
  // de avisos hacia adelante) y cuando llegan bitácoras de otro dispositivo
  // (si ya escribiste hoy en otro celular, aquí tampoco avisa).
  useEffect(() => {
    if (versionDatos < 0) return;
    reprogramarRecordatorioBitacora();
    // Mi día y Listas: los avisos de un solo día se van venciendo y los
    // cambios de otro dispositivo deben verse aquí
    reprogramarOrganizar();
    // Racha: el aviso de "racha en peligro" y los widgets dicen tu racha
    // real (también si sumaste hoy en otro celular)
    refrescarRacha();
    // Gastos fijos: registra los que ya tocaban y apunta el aviso al próximo pago
    aplicarFijos()
      .catch((e) => console.log("Error aplicando gastos fijos:", e))
      .finally(() => reprogramarRecordatoriosFijos());
  }, [versionDatos]);

  // Cada hábito o tarea que marcas rehace los avisos de racha y redibuja
  // los widgets de la pantalla de inicio (ver src/racha/refrescar.js)
  useEffect(() => vigilarRacha(), []);

  useEffect(() => {
    // Primero el permiso de notificaciones; después se vuelven a programar
    // las alarmas por si Android las perdió (ej: al actualizar la app).
    pedirPermisos().then(() =>
      reprogramarAlarmas().catch((e) =>
        console.log("Error programando alarmas:", e),
      ),
    );
  }, []);

  // Vuelve a la pantalla de la que viniste (ver backBehavior abajo). Si no hay
  // historial (ej: se abrió desde una notificación) vuelve a "Más".
  function volver() {
    if (router.canGoBack()) router.back();
    // El cast evita el error de tipos mientras Expo no regenere las rutas tipadas
    else router.replace("/mas" as Href);
  }

  return (
    // View contenedor: los avisos del juego flotan encima de cualquier pestaña
    <View style={{ flex: 1 }}>
      <Tabs
        // Por defecto las pestañas "vuelven" siempre a la primera (Hoy). Con
        // "history" la flecha y el botón atrás de Android regresan a donde
        // estabas: si abriste Gastos desde Más, vuelves a Más.
        backBehavior="history"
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
              headerShown: !("sinBarra" in p && p.sinBarra),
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
                      <Ionicons
                        name="arrow-back"
                        size={22}
                        color={colors.text}
                      />
                    </TouchableOpacity>
                  )
                : undefined,
            }}
          />
        ))}
      </Tabs>
      <AvisosJuego />
    </View>
  );
}
