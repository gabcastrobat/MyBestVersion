import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../constants/colors";
import { espacio, radio, tipo } from "../constants/tema";
import { useSesion } from "../sync/sesion";
import { abrirPolitica } from "../utils/abrirPolitica";
import { Boton } from "./Boton";
import { Casilla, estiloCasilla } from "./Casilla";
import { HojaBorrar } from "./SeccionCuenta";

// Autorización de tratamiento de datos (Ley 1581 de 2012, art. 9 y 12).
// Sale ANTES de usar la app cuando la cuenta no la ha dado: cuentas que ya
// existían, cuentas nuevas creadas con Google, o cuando cambia la versión
// de la política. Informa lo que exige el art. 12 (finalidad, derechos,
// quién responde, que lo sensible es opcional) y pide la aceptación con
// casillas sin marcar.

const PUNTOS = [
  {
    icono: "person-circle-outline",
    titulo: "Qué datos y para qué",
    texto:
      "Tu nombre y correo, para tu cuenta. Lo que registras (hábitos, tareas, gastos...), para tenerlo en todos tus dispositivos. Nada se vende ni se usa para publicidad.",
  },
  {
    icono: "earth-outline",
    titulo: "Dónde se guardan",
    texto:
      "En servidores fuera de Colombia: la base de datos (Neon), el servidor de la app (Expo / Cloudflare) y Google cuando usas la IA, entras con Google o conectas Google Calendar. Aceptar incluye esa transferencia internacional.",
  },
  {
    icono: "shield-checkmark-outline",
    titulo: "Tus derechos",
    texto:
      "Conocer, actualizar y rectificar tus datos, pedir prueba de esta autorización, retirarla, borrar tu cuenta y quejarte ante la Superintendencia de Industria y Comercio. Todo desde Más → Privacidad y seguridad.",
  },
];

export function PantallaAutorizacion() {
  const { legal, usuario, aceptarPolitica, salir, pedirCodigoBorrar, borrarCuenta } = useSesion();
  const previa = legal?.autorizaciones?.sensibles;
  const [politica, setPolitica] = useState(false);
  const [edad, setEdad] = useState(false);
  // Si ya había decidido antes (cambio de versión), se respeta su decisión
  const [sensibles, setSensibles] = useState(previa?.otorgada === true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const [borrar, setBorrar] = useState(false);
  const cambioDeVersion = !!legal?.autorizaciones?.tratamiento;

  async function aceptar() {
    if (!politica || !edad) {
      return setError("Marca las dos primeras casillas para seguir.");
    }
    setError(null);
    setEnviando(true);
    try {
      await aceptarPolitica({ sensibles });
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  }

  function noAcepto() {
    Alert.alert(
      "Sin autorización",
      "Sin ella no podemos guardar tus datos en tu cuenta, así que no puedes usar la app con sesión iniciada. Puedes cerrar sesión (tus datos siguen en tu cuenta) o borrar la cuenta y todo lo que tiene.",
      [
        { text: "Volver", style: "cancel" },
        { text: "Borrar mi cuenta", style: "destructive", onPress: () => setBorrar(true) },
        { text: "Cerrar sesión", onPress: () => salir({ forzar: true }).catch(() => {}) },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.fondo}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <View style={styles.caja}>
          <Text style={styles.titulo}>
            {cambioDeVersion ? "Actualizamos la política de datos" : "Antes de seguir: tus datos"}
          </Text>
          <Text style={styles.sub}>
            {cambioDeVersion
              ? "Cambió la forma en que tratamos tus datos. Léela y vuelve a autorizar para seguir sincronizando."
              : "La ley colombiana (Ley 1581 de 2012) pide tu autorización previa e informada para guardar tus datos. Esto es lo importante:"}
          </Text>

          {PUNTOS.map((p) => (
            <View key={p.titulo} style={styles.punto}>
              <Ionicons name={p.icono} size={22} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.puntoTitulo}>{p.titulo}</Text>
                <Text style={styles.puntoTexto}>{p.texto}</Text>
              </View>
            </View>
          ))}

          <Casilla
            marcada={politica}
            onCambiar={setPolitica}
            etiqueta="Leí y acepto la Política de Tratamiento de Datos Personales"
          >
            <Text style={estiloCasilla.label}>
              Leí y acepto la{" "}
              <Text
                style={estiloCasilla.enlace}
                onPress={() => abrirPolitica()}
                accessibilityRole="link"
              >
                Política de Tratamiento de Datos Personales
              </Text>
              , incluida la transferencia internacional.
            </Text>
          </Casilla>
          <Casilla
            marcada={edad}
            onCambiar={setEdad}
            etiqueta="Tengo 18 años o más"
          >
            Tengo 18 años o más.
          </Casilla>

          <View style={styles.sensibles}>
            <Text style={styles.opcional}>OPCIONAL</Text>
            <Casilla
              marcada={sensibles}
              onCambiar={setSensibles}
              etiqueta="Autorizo el tratamiento de mis datos sensibles de salud y diario. Opcional."
            >
              <Text style={estiloCasilla.label}>
                Autorizo mis <Text style={styles.fuerte}>datos sensibles</Text>: comidas, peso,
                agua y ayuno (salud), el ánimo de mi diario y las fotos de mi cara para la IA de
                cortes.
              </Text>
            </Casilla>
            <Text style={styles.nota}>
              No estás obligado a darla y la app funciona igual. Sin ella, Comida y Bitácoras se
              quedan solo en este teléfono (no se sincronizan) y no puedes usar la IA de comidas ni
              de cortes. La puedes cambiar cuando quieras.
            </Text>
          </View>

          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}

          {enviando ? (
            <ActivityIndicator color={colors.text} style={{ marginVertical: espacio.lg }} />
          ) : (
            <>
              <Boton titulo="Aceptar y seguir" onPress={aceptar} />
              <Boton titulo="No acepto" variante="texto" onPress={noAcepto} />
            </>
          )}
          <Text style={styles.cuenta}>Sesión: {usuario?.email}</Text>
        </View>
      </ScrollView>
      <HojaBorrar
        visible={borrar}
        conPassword={usuario?.tienePassword !== false}
        onClose={() => setBorrar(false)}
        onPedirCodigo={pedirCodigoBorrar}
        onBorrar={borrarCuenta}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: colors.background },
  contenido: { flexGrow: 1, justifyContent: "center", padding: espacio.xl },
  caja: { width: "100%", maxWidth: 520, alignSelf: "center" },
  titulo: { ...tipo.grande, color: colors.text, marginBottom: espacio.sm },
  sub: { ...tipo.cuerpo, color: colors.textSecondary, lineHeight: 20, marginBottom: espacio.lg },
  punto: {
    flexDirection: "row",
    gap: espacio.md,
    backgroundColor: colors.card,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    marginBottom: espacio.sm,
  },
  puntoTitulo: { ...tipo.subtitulo, color: colors.text, marginBottom: 2 },
  puntoTexto: { ...tipo.cuerpo, color: colors.textSecondary, lineHeight: 20 },
  sensibles: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radio.tarjeta,
    padding: espacio.md,
    marginTop: espacio.sm,
    marginBottom: espacio.md,
  },
  opcional: { ...tipo.etiqueta, color: colors.accent },
  fuerte: { color: colors.text, fontWeight: "600" },
  nota: { ...tipo.pie, color: colors.textMuted, lineHeight: 17 },
  error: { color: colors.danger, fontSize: 14, marginBottom: espacio.md },
  cuenta: { ...tipo.pie, color: colors.textMuted, textAlign: "center", marginTop: espacio.sm },
});
