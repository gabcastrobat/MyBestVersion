import { useEffect, useRef, useState } from "react";
import { Keyboard, Platform } from "react-native";

const MARGEN = 16; // aire entre lo que se quiere ver y el borde del teclado

/**
 * Para pantallas con un ScrollView largo y campos de texto abajo (ej: la
 * revisión semanal de Mi plan).
 *
 * Con edge-to-edge (SDK 54) Android ya no encoge la ventana al abrir el
 * teclado: lo pone ENCIMA, y lo que está al final del scroll queda tapado
 * sin forma de subirlo. Este hook:
 *   1. mide cuánto tapa el teclado de verdad (posición en ventana, así que
 *      da 0 si el sistema sí encogió la ventana y no se suma dos veces),
 *   2. devuelve ese alto como `tapa` para sumarlo al paddingBottom del
 *      contenido (así hay espacio para hacer scroll por encima del teclado),
 *   3. desplaza el scroll para que la zona enfocada quede entera a la vista.
 *
 * Uso:
 *   const t = useScrollConTeclado();
 *   <View ref={t.contenedorRef} style={{ flex: 1 }}>
 *     <ScrollView ref={t.scrollRef} onLayout={t.onLayoutScroll}
 *       contentContainerStyle={{ paddingBottom: 40 + t.tapa }}>
 *       <View onLayout={t.zona("revision")}>            ← hijo directo del contenido
 *         <TextInput onFocus={() => t.mostrar("revision")} />
 */
export function useScrollConTeclado() {
  const scrollRef = useRef(null);
  const contenedorRef = useRef(null);
  const [tapa, setTapa] = useState(0);
  const tapaRef = useRef(0);
  const altoScroll = useRef(0);
  const zonas = useRef({}); // nombre → { y, alto } en coordenadas del contenido
  const enfocada = useRef(null);

  // Lleva la zona enfocada justo encima del teclado. Si la zona es más alta
  // que el hueco visible, se prioriza su parte de arriba (donde está el campo).
  function llevarAVista() {
    const z = zonas.current[enfocada.current];
    if (!z || !scrollRef.current) return;
    const visible = altoScroll.current - tapaRef.current;
    const y = Math.min(z.y - MARGEN, z.y + z.alto + MARGEN - visible);
    // Espera un cuadro a que se pinte el paddingBottom nuevo; si no, el
    // scroll todavía no llega tan abajo y se queda corto.
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true }));
  }

  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const subShow = Keyboard.addListener(showEvt, (e) => {
      const tecladoY = e.endCoordinates.screenY;
      if (!contenedorRef.current) return;
      contenedorRef.current.measureInWindow((_x, y, _w, alto) => {
        const solape = Math.max(0, Math.round(y + alto - tecladoY));
        tapaRef.current = solape;
        setTapa(solape);
        llevarAVista();
      });
    });
    const subHide = Keyboard.addListener(hideEvt, () => {
      tapaRef.current = 0;
      setTapa(0);
      enfocada.current = null;
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  return {
    scrollRef,
    contenedorRef,
    tapa,
    onLayoutScroll: (e) => {
      altoScroll.current = e.nativeEvent.layout.height;
    },
    zona: (nombre) => (e) => {
      const { y, height } = e.nativeEvent.layout;
      zonas.current[nombre] = { y, alto: height };
    },
    // Llamar en onFocus. Si el teclado ya estaba abierto (se pasó de un
    // campo a otro) no habrá evento nuevo del teclado: se desplaza ya.
    mostrar: (nombre) => {
      enfocada.current = nombre;
      if (tapaRef.current > 0) llevarAVista();
    },
  };
}
