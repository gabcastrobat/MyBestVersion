import { useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { analizarClima } from "../src/armario/clima";
import { paletaPorId } from "../src/armario/colorimetria";
import { BuscadorCiudad, TestColorimetria } from "../src/components/armario/Hojas";
import { HojaMejorarArmario, HojaOutfitsPrenda } from "../src/components/armario/HojasOutfits";
import { PrendaEditor } from "../src/components/armario/PrendaEditor";
import { BORRADOR_INICIAL, TabArmar } from "../src/components/armario/TabArmar";
import { TabArmario } from "../src/components/armario/TabArmario";
import { TabCarrusel } from "../src/components/armario/TabCarrusel";
import { TabEstilo } from "../src/components/armario/TabEstilo";
import { TabHoy } from "../src/components/armario/TabHoy";
import { Segmento } from "../src/components/armario/ui";
import { ACENTO } from "../src/armario/catalogo";
import { colors } from "../src/constants/colors";
import { useArmario } from "../src/hooks/useArmario";

// Armario: digitaliza tu ropa y recibe cada día un outfit según el clima,
// tu colorimetría y tu ánimo, puesto sobre un maniquí.
// (Ideas del proyecto "Carrusel de atuendos").

const TABS = [
  { id: "hoy", nombre: "Hoy", icono: "sparkles-outline" },
  { id: "armar", nombre: "Armar", icono: "body-outline" },
  { id: "carrusel", nombre: "Carrusel", icono: "albums-outline" },
  { id: "armario", nombre: "Armario", icono: "shirt-outline" },
  { id: "estilo", nombre: "Estilo", icono: "color-palette-outline" },
];

export default function ArmarioScreen() {
  const armario = useArmario();
  const [tab, setTab] = useState("hoy");
  const [editor, setEditor] = useState({ visible: false, prenda: null, n: 0 });
  const [verCiudad, setVerCiudad] = useState(false);
  const [verTest, setVerTest] = useState(false);
  const [ancla, setAncla] = useState({ visible: false, prenda: null });
  const [verTienda, setVerTienda] = useState(false);
  // Outfit a medio armar: vive aquí para no perderse al cambiar de pestaña
  const [borrador, setBorrador] = useState(BORRADOR_INICIAL);

  const { ajustes, clima } = armario;
  const analisis = useMemo(
    () => (clima ? analizarClima(clima, ajustes.ajusteAbrigo || 0) : null),
    [clima, ajustes.ajusteAbrigo],
  );
  const paleta = useMemo(() => paletaPorId(ajustes.paletaId), [ajustes.paletaId]);

  const acciones = {
    nuevaPrenda: () => setEditor((e) => ({ visible: true, prenda: null, n: e.n + 1 })),
    editarPrenda: (prenda) => setEditor((e) => ({ visible: true, prenda, n: e.n + 1 })),
    elegirCiudad: () => setVerCiudad(true),
    hacerTest: () => setVerTest(true),
    armarCon: (prenda) => setAncla({ visible: true, prenda }),
    mejorarArmario: () => setVerTienda(true),
    irA: setTab,
  };

  if (armario.cargando) {
    return (
      <View style={[styles.container, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={ACENTO} size="large" />
      </View>
    );
  }

  const props = { armario, analisis, paleta, acciones };

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        <Segmento opciones={TABS} valor={tab} onChange={setTab} />
      </View>
      {tab === "hoy" ? <TabHoy {...props} /> : null}
      {tab === "armar" ? <TabArmar {...props} borrador={borrador} setBorrador={setBorrador} /> : null}
      {tab === "carrusel" ? <TabCarrusel {...props} /> : null}
      {tab === "armario" ? <TabArmario {...props} /> : null}
      {tab === "estilo" ? <TabEstilo {...props} /> : null}

      <PrendaEditor
        key={editor.n}
        visible={editor.visible}
        prenda={editor.prenda}
        onClose={() => setEditor((e) => ({ ...e, visible: false }))}
        ajustes={ajustes}
        onGuardar={armario.guardar}
        onEliminar={armario.eliminar}
        onArmarOutfits={acciones.armarCon}
      />
      <HojaOutfitsPrenda
        visible={ancla.visible}
        ancla={ancla.prenda}
        armario={armario}
        analisis={analisis}
        paleta={paleta}
        onClose={() => setAncla((a) => ({ ...a, visible: false }))}
        onMejorar={() => {
          setAncla((a) => ({ ...a, visible: false }));
          setVerTienda(true);
        }}
      />
      <HojaMejorarArmario
        visible={verTienda}
        armario={armario}
        analisis={analisis}
        paleta={paleta}
        onClose={() => setVerTienda(false)}
      />
      <BuscadorCiudad
        visible={verCiudad}
        onClose={() => setVerCiudad(false)}
        onElegir={async (ciudad) => {
          await armario.ajustar({ ciudad });
          setVerCiudad(false);
        }}
      />
      <TestColorimetria
        visible={verTest}
        onClose={() => setVerTest(false)}
        onResultado={(r) => armario.ajustar(r)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  tabs: { paddingTop: 8, paddingBottom: 6 },
});

// Si esta pantalla revienta se ve un aviso con "Reintentar" en vez de cerrarse la app
export { ErrorBoundary } from "../src/components/PantallaError";
