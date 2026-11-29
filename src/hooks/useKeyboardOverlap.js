import { useEffect, useRef, useState } from "react";
import { Keyboard, Platform } from "react-native";

/**
 * Cuánto tapa el teclado la parte de abajo de un contenedor a pantalla completa
 * (ej: el fondo de un Modal). Se usa como paddingBottom para que el contenido
 * suba por encima del teclado.
 *
 * Se calcula con la posición real del teclado (screenY) en vez de su altura:
 * si el sistema ya encogió la ventana (Android sin edge-to-edge), el solape es
 * 0 y no se suma el espacio dos veces; con edge-to-edge (SDK 54) o en iOS,
 * el solape es la altura del teclado.
 *
 * @returns {{ overlap: number, onLayout: Function }}
 *   onLayout va en el contenedor que ocupa toda la pantalla.
 */
export function useKeyboardOverlap() {
  const [overlap, setOverlap] = useState(0);
  const alturaContenedor = useRef(0);
  const tecladoY = useRef(null);

  function recalcular() {
    if (tecladoY.current == null || alturaContenedor.current === 0) {
      setOverlap(0);
      return;
    }
    setOverlap(Math.max(0, alturaContenedor.current - tecladoY.current));
  }

  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const subShow = Keyboard.addListener(showEvt, (e) => {
      tecladoY.current = e.endCoordinates.screenY;
      recalcular();
    });
    const subHide = Keyboard.addListener(hideEvt, () => {
      tecladoY.current = null;
      recalcular();
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  function onLayout(e) {
    alturaContenedor.current = e.nativeEvent.layout.height;
    recalcular();
  }

  return { overlap, onLayout };
}
