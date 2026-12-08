import { Image } from "expo-image";
import { useState } from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";
import { COLOR_MANIQUI, infoSubtipo } from "../../armario/catalogo";
import { ajustarLuz, hexALch } from "../../armario/color";

// Maniquí "figurín" dibujado con Views (sin módulos nativos ni 3D real):
// cuerpo neutro en pose A y cada prenda como una forma plantilla coloreada
// con su color y su patrón (equivale al "Nivel 2" del plan, en 2D).
// Se puede inclinar arrastrando (±25°) y vuelve solo a su sitio.
//
// Sistema de coordenadas base: 200 × 440; todo se escala con `alto`.

const BASE_W = 200;
const BASE_H = 440;
const CX = 100;

const SILUETAS = {
  FEMENINA: { hombros: 66, cintura: 50, cadera: 74, pierna: 30, brazo: 14, anguloBrazo: 15 },
  MASCULINA: { hombros: 82, cintura: 64, cadera: 66, pierna: 31, brazo: 16, anguloBrazo: 13 },
};

function colorSecundario(prenda, principal) {
  const otro = prenda?.colores?.[1]?.hex;
  if (otro) return otro;
  return hexALch(principal).L > 55 ? ajustarLuz(principal, -28) : ajustarLuz(principal, 30);
}

/** Bloque con sombreado lateral (da volumen) y patrón opcional. */
function Pieza({ s, x, y, w, h, color, r = 0, radios, rot, origen = "top", patron, color2, borde, children, sombra = true, textura }) {
  const estiloRadios = radios
    ? {
        borderTopLeftRadius: radios[0] * s,
        borderTopRightRadius: radios[1] * s,
        borderBottomRightRadius: radios[2] * s,
        borderBottomLeftRadius: radios[3] * s,
      }
    : { borderRadius: r * s };
  return (
    <View
      style={[
        {
          position: "absolute",
          left: x * s,
          top: y * s,
          width: w * s,
          height: h * s,
          backgroundColor: color,
          overflow: "hidden",
        },
        estiloRadios,
        rot ? { transform: [{ rotate: `${rot}deg` }], transformOrigin: origen } : null,
        borde ? { borderWidth: 1 * s, borderColor: borde } : null,
      ]}
    >
      {textura ? (
        <RecorteFoto uri={textura.uri} recorte={textura.recorte} w={w * s} h={h * s} fondo={color} difuminar={false} />
      ) : patron && patron !== "LISO" ? (
        <Patron tipo={patron} color={color2} colorBase={color} w={w} h={h} s={s} />
      ) : null}
      {children}
      {sombra ? (
        <>
          <View pointerEvents="none" style={[styles.luz, { width: `${28}%` }]} />
          <View pointerEvents="none" style={[styles.sombra, { width: `${30}%` }]} />
        </>
      ) : null}
    </View>
  );
}

export const RECORTE_INICIAL = { x: 0.5, y: 0.4, zoom: 2.4 };

/**
 * Muestra un trozo de la foto de la prenda (el estampado) dentro de un
 * rectángulo de w × h px. `recorte` = centro del trozo en la foto (0-1) y
 * cuánto se acerca (zoom 1 = el ancho de la foto entra justo).
 * Los bordes se funden con el color de la tela para que no se vea "pegado".
 */
export function RecorteFoto({ uri, recorte, w, h, fondo, difuminar = true }) {
  const [aspecto, setAspecto] = useState(0.8);
  const r = { ...RECORTE_INICIAL, ...(recorte || {}) };
  const anchoImg = w * r.zoom;
  const altoImg = anchoImg / aspecto;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: w, height: h, overflow: "hidden", backgroundColor: fondo }}>
      <Image
        source={{ uri }}
        onLoad={(e) => {
          const { width, height } = e?.source || {};
          if (width && height) setAspecto(width / height);
        }}
        contentFit="fill"
        style={{ position: "absolute", width: anchoImg, height: altoImg, left: w / 2 - r.x * anchoImg, top: h / 2 - r.y * altoImg }}
      />
      {difuminar && fondo
        ? [0.55, 0.3, 0.14].map((op, i) => (
            <View
              key={i}
              style={{ position: "absolute", left: i * 1.5, top: i * 1.5, right: i * 1.5, bottom: i * 1.5, borderWidth: 1.6, borderColor: fondo, opacity: op, borderRadius: 3 }}
            />
          ))
        : null}
    </View>
  );
}

/**
 * Estampado frontal en el pecho: el trozo real de la foto si la hay; si no,
 * un gráfico sobrio (bloque + "texto") en el segundo color, nunca puntos.
 */
function Grafico({ s, prenda, ancho, alto, top }) {
  const w = ancho * s;
  const h = alto * s;
  const estilo = { position: "absolute", top: top * s, left: "50%", marginLeft: -w / 2, width: w, height: h };
  if (prenda.foto) {
    return (
      <View style={estilo}>
        <RecorteFoto uri={prenda.foto} recorte={prenda.recorte} w={w} h={h} fondo={prenda.color} />
      </View>
    );
  }
  const c = prenda.color2;
  return (
    <View style={[estilo, { alignItems: "center", justifyContent: "center", gap: 2.2 * s }]}>
      <View style={{ width: w * 0.42, height: h * 0.42, borderRadius: 3 * s, borderWidth: 1.6 * s, borderColor: c, opacity: 0.9 }} />
      <View style={{ width: w * 0.86, height: 3 * s, borderRadius: 1.5 * s, backgroundColor: c, opacity: 0.9 }} />
      <View style={{ width: w * 0.56, height: 2 * s, borderRadius: 1 * s, backgroundColor: c, opacity: 0.6 }} />
    </View>
  );
}

// Pseudoaleatorio estable (el estampado no "baila" entre renders)
function semilla(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function Patron({ tipo, color, colorBase, w, h, s }) {
  const items = [];
  if (tipo === "RAYAS") {
    for (let y = 3; y < h; y += 9) {
      items.push(<View key={y} style={{ position: "absolute", left: 0, right: 0, top: y * s, height: 3.2 * s, backgroundColor: color, opacity: 0.75 }} />);
    }
  } else if (tipo === "CUADROS") {
    for (let y = 4; y < h; y += 12) {
      items.push(<View key={`h${y}`} style={{ position: "absolute", left: 0, right: 0, top: y * s, height: 3 * s, backgroundColor: color, opacity: 0.5 }} />);
    }
    for (let x = 4; x < w; x += 12) {
      items.push(<View key={`v${x}`} style={{ position: "absolute", top: 0, bottom: 0, left: x * s, width: 3 * s, backgroundColor: color, opacity: 0.5 }} />);
    }
  } else if (tipo === "ESTAMPADO_TOTAL") {
    // Manchas orgánicas de distinto tamaño, giro y tono (no una grilla)
    const tonos = [color, ajustarLuz(colorBase, 18), ajustarLuz(color, -12)];
    const n = Math.round((w * h) / 70);
    for (let i = 0; i < n; i++) {
      const tam = 3 + semilla(i + w) * 7;
      items.push(
        <View
          key={i}
          style={{
            position: "absolute",
            left: (semilla(i * 3 + h) * w - tam / 2) * s,
            top: (semilla(i * 7 + 1) * h - tam / 2) * s,
            width: tam * s,
            height: tam * (0.5 + semilla(i * 5) * 0.6) * s,
            borderRadius: tam * s,
            backgroundColor: tonos[i % 3],
            opacity: 0.7,
            transform: [{ rotate: `${Math.round(semilla(i * 11) * 180)}deg` }],
          }}
        />,
      );
    }
  } else if (tipo === "TEXTURA") {
    for (let y = 2; y < h; y += 5) {
      items.push(<View key={y} style={{ position: "absolute", left: 0, right: 0, top: y * s, height: 1 * s, backgroundColor: color, opacity: 0.25 }} />);
    }
  }
  return <>{items}</>;
}

/** Trapecio (falda, falda del vestido): angosto arriba, ancho abajo. */
function Trapecio({ s, x, y, wArriba, extra, h, color }) {
  return (
    <View
      style={{
        position: "absolute",
        left: (x - extra) * s,
        top: y * s,
        width: wArriba * s,
        height: 0,
        borderBottomWidth: h * s,
        borderBottomColor: color,
        borderLeftWidth: extra * s,
        borderRightWidth: extra * s,
        borderLeftColor: "transparent",
        borderRightColor: "transparent",
      }}
    />
  );
}

function rasgosPrenda(p) {
  if (!p) return null;
  const info = infoSubtipo(p);
  const color = p.colorPrincipal || p.colores?.[0]?.hex || "#888888";
  const original = p.patron || "LISO";
  return {
    ...info,
    subtipo: p.subtipo,
    color,
    color2: colorSecundario(p, color),
    // El estampado en el pecho NO se repite por toda la tela (ni en mangas)
    patron: original === "ESTAMPADO" ? "LISO" : original,
    grafico: original === "ESTAMPADO",
    foto: p.foto || null,
    recorte: p.recorte || null,
    // Estampado completo + foto: la tela misma de la foto como textura
    textura: original === "ESTAMPADO_TOTAL" && p.foto ? { uri: p.foto, recorte: { ...(p.recorte || {}), zoom: Math.max(3, p.recorte?.zoom || 0) } } : null,
  };
}

export function Maniqui({ outfit, silueta = "FEMENINA", colorCuerpo = "GRIS", alto = 360, interactivo = true }) {
  const s = alto / BASE_H;
  const S = SILUETAS[silueta] || SILUETAS.FEMENINA;
  const piel = COLOR_MANIQUI[colorCuerpo] || COLOR_MANIQUI.GRIS;
  const pielSombra = ajustarLuz(piel, -14);

  const [giro] = useState(() => new Animated.Value(0));
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => giro.setValue(Math.max(-25, Math.min(25, g.dx / 4))),
      onPanResponderRelease: () =>
        Animated.spring(giro, { toValue: 0, friction: 4, tension: 40, useNativeDriver: true }).start(),
      onPanResponderTerminate: () =>
        Animated.spring(giro, { toValue: 0, friction: 4, useNativeDriver: true }).start(),
    }),
  );

  const sup = rasgosPrenda(outfit?.superior);
  const inf = rasgosPrenda(outfit?.inferior);
  const pieza = rasgosPrenda(outfit?.pieza);
  const ext = rasgosPrenda(outfit?.exterior);
  const zap = rasgosPrenda(outfit?.calzado);
  const acc = rasgosPrenda(outfit?.accesorio);

  // Geometría del cuerpo
  const hombroX = CX - S.hombros / 2;
  const cinturaX = CX - S.cintura / 2;
  const caderaX = CX - S.cadera / 2;
  const sepPiernas = 3;
  const piernaIzqX = CX - sepPiernas / 2 - S.pierna;
  const piernaDerX = CX + sepPiernas / 2;
  const largoBrazo = 150;
  const largoPierna = 206;
  const yPierna = 196;

  const mangaDe = (r) => {
    if (!r) return 0;
    if (r.manga === "larga") return largoBrazo - 18;
    if (r.manga === "corta") return 46;
    return 0;
  };
  const superiorVisible = pieza || sup;
  const manga = mangaDe(superiorVisible);
  const mangaExt = ext ? largoBrazo - 12 : 0;

  const largoInferior = inf ? (inf.largo === "corto" ? 62 : inf.largo === "midi" ? 120 : largoPierna - 8) : 0;
  const esFalda = outfit?.inferior?.tipo === "FALDA";

  function brazo(lado) {
    const izq = lado === "izq";
    const x = izq ? hombroX - S.brazo + 9 : CX + S.hombros / 2 - 9;
    return (
      <View
        style={{
          position: "absolute",
          left: x * s,
          top: 62 * s,
          width: S.brazo * s,
          height: largoBrazo * s,
          transform: [{ rotate: `${izq ? S.anguloBrazo : -S.anguloBrazo}deg` }],
          transformOrigin: "top",
        }}
      >
        <Pieza s={s} x={0} y={0} w={S.brazo} h={largoBrazo} color={piel} r={S.brazo / 2} />
        {manga ? (
          <Pieza s={s} x={-2} y={-4} w={S.brazo + 4} h={manga + 4} color={superiorVisible.color} radios={[8, 8, 4, 4]} patron={superiorVisible.patron} color2={superiorVisible.color2} textura={superiorVisible.textura}>
            {superiorVisible.capa === "MEDIA" ? (
              <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 7 * s, backgroundColor: ajustarLuz(superiorVisible.color, -10) }} />
            ) : null}
          </Pieza>
        ) : null}
        {mangaExt ? (
          <Pieza s={s} x={-3} y={-6} w={S.brazo + 6} h={mangaExt + 6} color={ext.color} radios={[9, 9, 5, 5]} patron={ext.patron} color2={ext.color2}>
            <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 5 * s, backgroundColor: ajustarLuz(ext.color, -14) }} />
          </Pieza>
        ) : null}
        {acc?.anclaje === "muneca" && izq ? (
          <Pieza s={s} x={-1.5} y={largoBrazo - 24} w={S.brazo + 3} h={6} color={acc.color} r={2} borde={ajustarLuz(acc.color, -20)} sombra={false} />
        ) : null}
      </View>
    );
  }

  function pierna(lado) {
    const izq = lado === "izq";
    const x = izq ? piernaIzqX : piernaDerX;
    const pantalonLargo = inf && !esFalda;
    return (
      <View
        style={{
          position: "absolute",
          left: x * s,
          top: yPierna * s,
          width: S.pierna * s,
          height: (largoPierna + 20) * s,
          transform: [{ rotate: `${izq ? 1.6 : -1.6}deg` }],
          transformOrigin: "top",
        }}
      >
        <Pieza s={s} x={3} y={0} w={S.pierna - 6} h={largoPierna} color={piel} radios={[10, 10, 8, 8]} />
        {pantalonLargo ? (
          <Pieza
            s={s}
            x={inf.ajustado ? 2 : 0}
            y={-6}
            w={inf.ajustado ? S.pierna - 4 : S.pierna}
            h={largoInferior + 6}
            color={inf.color}
            radios={[4, 4, 3, 3]}
            patron={inf.patron}
            color2={inf.color2}
          >
            {outfit.inferior.subtipo === "jean" ? (
              <View style={{ position: "absolute", top: 0, bottom: 0, left: izq ? undefined : 4 * s, right: izq ? 4 * s : undefined, width: 1 * s, backgroundColor: ajustarLuz(inf.color, 22), opacity: 0.6 }} />
            ) : null}
            {outfit.inferior.subtipo === "jogger" ? (
              <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 6 * s, backgroundColor: ajustarLuz(inf.color, -12) }} />
            ) : null}
          </Pieza>
        ) : null}
        {/* Calzado */}
        {zap ? (
          zap.subtipo === "botas" ? (
            <Pieza s={s} x={1} y={largoPierna - 44} w={S.pierna - 2} h={58} color={zap.color} radios={[5, 5, 9, 12]}>
              <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 5 * s, backgroundColor: ajustarLuz(zap.color, -22) }} />
            </Pieza>
          ) : zap.subtipo === "sandalias" ? (
            <>
              <Pieza s={s} x={2} y={largoPierna - 4} w={S.pierna - 2} h={14} color={piel} radios={[6, 6, 8, 10]} />
              <Pieza s={s} x={1} y={largoPierna + 2} w={S.pierna} h={4} color={zap.color} r={2} sombra={false} />
              <Pieza s={s} x={1} y={largoPierna + 10} w={S.pierna} h={4} color={ajustarLuz(zap.color, -15)} r={2} sombra={false} />
            </>
          ) : (
            <Pieza
              s={s}
              x={izq ? -3 : 1}
              y={largoPierna - 8}
              w={S.pierna + 2}
              h={zap.subtipo === "tacones" ? 14 : 20}
              color={zap.color}
              radios={izq ? [8, 6, 6, 12] : [6, 8, 12, 6]}
            >
              {zap.subtipo === "tenis" ? (
                <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 5 * s, backgroundColor: hexALch(zap.color).L > 80 ? "#D9D9D9" : "#F4F4F4" }} />
              ) : null}
            </Pieza>
          )
        ) : (
          <Pieza s={s} x={izq ? 0 : 2} y={largoPierna - 6} w={S.pierna - 2} h={16} color={pielSombra} radios={izq ? [8, 6, 6, 12] : [6, 8, 12, 6]} />
        )}
      </View>
    );
  }

  const yTorso = 56;
  const finSuperior = superiorVisible ? (superiorVisible.capa === "MEDIA" ? 186 : 180) : 0;
  const anchoTorsoSup = sup?.manga === "sin" ? S.hombros - 10 : S.hombros + 4;
  const esHoodie = !!sup?.capucha;

  return (
    <View
      style={{ width: BASE_W * s, height: BASE_H * s, alignItems: "center" }}
      {...(interactivo ? pan.panHandlers : {})}
      accessible
      accessibilityLabel={interactivo ? "Maniquí con el outfit. Arrastra a los lados para girarlo." : "Maniquí con el outfit"}
    >
      {/* Piso y halo */}
      <View style={[styles.halo, { width: 170 * s, height: 170 * s, borderRadius: 85 * s, top: 120 * s, left: 15 * s }]} />
      <View style={[styles.piso, { width: 130 * s, height: 18 * s, borderRadius: 65 * s, top: (BASE_H - 26) * s, left: 35 * s }]} />

      <Animated.View
        style={{
          width: BASE_W * s,
          height: BASE_H * s,
          transform: [
            { perspective: 900 },
            { rotateY: giro.interpolate({ inputRange: [-25, 25], outputRange: ["-25deg", "25deg"] }) },
          ],
        }}
      >
        {/* Capucha por detrás del cuello */}
        {(sup?.capucha && !ext) || ext?.capucha ? (
          <Pieza s={s} x={CX - 26} y={38} w={52} h={30} color={ajustarLuz((ext?.capucha ? ext : sup).color, -10)} r={15} />
        ) : null}

        {brazo("izq")}
        {brazo("der")}
        {pierna("izq")}
        {pierna("der")}

        {/* Torso */}
        <Pieza s={s} x={caderaX} y={160} w={S.cadera} h={48} color={piel} radios={[14, 14, 18, 18]} />
        <Pieza s={s} x={cinturaX - 3} y={108} w={S.cintura + 6} h={64} color={piel} r={10} />
        <Pieza s={s} x={hombroX} y={yTorso} w={S.hombros} h={62} color={piel} radios={[22, 22, 12, 12]} />
        <Pieza s={s} x={CX - 7} y={42} w={14} h={20} color={pielSombra} r={5} sombra={false} />
        <Pieza s={s} x={CX - 21} y={4} w={42} h={46} color={piel} r={21}>
          <View style={[styles.brilloCabeza, { width: 12 * s, height: 16 * s, borderRadius: 8 * s, left: 9 * s, top: 8 * s }]} />
        </Pieza>

        {/* Inferior: cintura del pantalón o falda */}
        {inf && !esFalda ? (
          <Pieza s={s} x={caderaX - 2} y={156} w={S.cadera + 4} h={50} color={inf.color} radios={[8, 8, 14, 14]} patron={inf.patron} color2={inf.color2}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 5 * s, backgroundColor: ajustarLuz(inf.color, -14) }} />
          </Pieza>
        ) : null}
        {inf && esFalda ? (
          <>
            <Trapecio s={s} x={caderaX - 2} y={158} wArriba={S.cadera + 4} extra={inf.largo === "corto" ? 10 : inf.largo === "midi" ? 18 : 24} h={inf.largo === "corto" ? 82 : inf.largo === "midi" ? 140 : 214} color={inf.color} />
            <Pieza s={s} x={caderaX - 2} y={156} w={S.cadera + 4} h={8} color={ajustarLuz(inf.color, -12)} r={3} sombra={false} />
          </>
        ) : null}

        {/* Vestido */}
        {pieza ? (
          <>
            <Trapecio s={s} x={caderaX - 2} y={166} wArriba={S.cadera + 4} extra={pieza.largo === "corto" ? 10 : pieza.largo === "midi" ? 18 : 24} h={pieza.largo === "corto" ? 84 : pieza.largo === "midi" ? 140 : 214} color={pieza.color} />
            <Pieza s={s} x={hombroX - 2} y={yTorso - 2} w={S.hombros + 4} h={64} color={pieza.color} radios={[22, 22, 10, 10]} patron={pieza.patron} color2={pieza.color2} textura={pieza.textura}>
              {pieza.grafico ? <Grafico s={s} prenda={pieza} ancho={Math.min(38, S.hombros * 0.48)} alto={30} top={18} /> : null}
            </Pieza>
            <Pieza s={s} x={Math.min(cinturaX, caderaX) - 4} y={110} w={Math.max(S.cintura, S.cadera) + 8} h={64} color={pieza.color} radios={[6, 6, 4, 4]} patron={pieza.patron} color2={pieza.color2} textura={pieza.textura} />
            <Pieza s={s} x={cinturaX - 2} y={146} w={S.cintura + 4} h={6} color={ajustarLuz(pieza.color, -16)} r={3} sombra={false} />
          </>
        ) : null}

        {/* Superior */}
        {sup ? (
          <>
            <Pieza s={s} x={CX - anchoTorsoSup / 2} y={yTorso - 3} w={anchoTorsoSup} h={66} color={sup.color} radios={[22, 22, 8, 8]} patron={sup.patron} color2={sup.color2} textura={sup.textura}>
              {sup.grafico ? (
                <Grafico s={s} prenda={sup} ancho={Math.min(46, anchoTorsoSup * 0.56)} alto={esHoodie ? 32 : 36} top={esHoodie ? 25 : 17} />
              ) : null}
            </Pieza>
            <Pieza
              s={s}
              x={Math.min(cinturaX, caderaX) - 4}
              y={108}
              w={Math.max(S.cintura, S.cadera) * 0.5 + S.cintura * 0.5 + 8}
              h={finSuperior - 108}
              color={sup.color}
              radios={[6, 6, 8, 8]}
              patron={sup.patron}
              color2={sup.color2}
              textura={sup.textura}
            >
              {/* Bolsillo canguro del hoodie */}
              {esHoodie ? (
                <View
                  style={{
                    position: "absolute",
                    left: "19%",
                    right: "19%",
                    bottom: 9 * s,
                    height: 25 * s,
                    backgroundColor: ajustarLuz(sup.color, -5),
                    borderTopWidth: 1.4 * s,
                    borderLeftWidth: 1.2 * s,
                    borderRightWidth: 1.2 * s,
                    borderColor: ajustarLuz(sup.color, -18),
                    borderTopLeftRadius: 9 * s,
                    borderTopRightRadius: 9 * s,
                  }}
                />
              ) : null}
              {sup.capa === "MEDIA" ? (
                <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 7 * s, backgroundColor: ajustarLuz(sup.color, -12) }} />
              ) : null}
            </Pieza>
            {/* Escote / cuello */}
            {esHoodie ? (
              <>
                {/* Borde de la capucha alrededor del cuello + cordones */}
                <Pieza s={s} x={CX - 15} y={47} w={30} h={15} color={ajustarLuz(sup.color, -14)} radios={[4, 4, 15, 15]} sombra={false}>
                  <View style={{ position: "absolute", left: 5 * s, right: 5 * s, top: 0, height: 9 * s, backgroundColor: pielSombra, borderBottomLeftRadius: 10 * s, borderBottomRightRadius: 10 * s }} />
                </Pieza>
                {[-6, 5].map((dx, i) => (
                  <View key={dx} style={{ position: "absolute", left: (CX + dx) * s, top: 59 * s, width: 1.6 * s, height: (i ? 17 : 20) * s, borderRadius: 1 * s, backgroundColor: hexALch(sup.color).L > 70 ? "#BDBDBD" : "#EDEDED" }} />
                ))}
              </>
            ) : sup.cuello ? (
              <>
                <Pieza s={s} x={CX - 11} y={50} w={10} h={12} color={ajustarLuz(sup.color, 12)} rot={-28} r={2} sombra={false} />
                <Pieza s={s} x={CX + 1} y={50} w={10} h={12} color={ajustarLuz(sup.color, 12)} rot={28} r={2} sombra={false} />
              </>
            ) : (
              <Pieza s={s} x={CX - 9} y={52} w={18} h={9} color={pielSombra} radios={[0, 0, 9, 9]} sombra={false} />
            )}
          </>
        ) : null}

        {/* Chaqueta / abrigo: dos paneles abiertos */}
        {ext ? (
          <>
            {["izq", "der"].map((lado) => {
              const largoExt = ext.largo === "largo" ? 300 : 196;
              const ancho = (S.hombros + 12) / 2 - 5;
              const x = lado === "izq" ? CX - 5 - ancho : CX + 5;
              return (
                <Pieza
                  key={lado}
                  s={s}
                  x={x}
                  y={yTorso - 5}
                  w={ancho}
                  h={largoExt - yTorso}
                  color={ext.color}
                  radios={lado === "izq" ? [22, 4, 4, 8] : [4, 22, 8, 4]}
                  patron={ext.patron}
                  color2={ext.color2}
                  textura={ext.textura}
                >
                  {outfit.exterior.subtipo === "acolchada"
                    ? [0, 1, 2, 3, 4, 5].map((i) => (
                        <View key={i} style={{ position: "absolute", left: 0, right: 0, top: (18 + i * 22) * s, height: 1.5 * s, backgroundColor: ajustarLuz(ext.color, -18) }} />
                      ))
                    : null}
                  {ext.estructurada ? (
                    <View
                      style={{
                        position: "absolute",
                        top: 2 * s,
                        [lado === "izq" ? "right" : "left"]: 0,
                        width: 10 * s,
                        height: 40 * s,
                        backgroundColor: ajustarLuz(ext.color, -14),
                        borderBottomLeftRadius: lado === "izq" ? 10 * s : 0,
                        borderBottomRightRadius: lado === "der" ? 10 * s : 0,
                      }}
                    />
                  ) : null}
                  <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 4 * s, backgroundColor: ajustarLuz(ext.color, -16) }} />
                </Pieza>
              );
            })}
          </>
        ) : null}

        {/* Accesorios */}
        {acc?.anclaje === "cuello" ? (
          <>
            <Pieza s={s} x={CX - 19} y={47} w={38} h={15} color={acc.color} r={7} />
            <Pieza s={s} x={CX + 4} y={56} w={12} h={58} color={ajustarLuz(acc.color, -8)} radios={[3, 3, 4, 4]} rot={-6}>
              <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 6 * s, backgroundColor: ajustarLuz(acc.color, 14) }} />
            </Pieza>
          </>
        ) : null}
        {acc?.subtipo === "gorra" ? (
          <>
            <Pieza s={s} x={CX - 22} y={2} w={44} h={22} color={acc.color} radios={[22, 22, 2, 2]} />
            <Pieza s={s} x={CX - 30} y={20} w={34} h={6} color={ajustarLuz(acc.color, -12)} r={3} sombra={false} />
          </>
        ) : null}
        {acc?.subtipo === "sombrero" ? (
          <>
            <Pieza s={s} x={CX - 38} y={16} w={76} h={9} color={ajustarLuz(acc.color, -8)} r={5} />
            <Pieza s={s} x={CX - 19} y={-4} w={38} h={24} color={acc.color} radios={[12, 12, 3, 3]}>
              <View style={{ position: "absolute", bottom: 3 * s, left: 0, right: 0, height: 4 * s, backgroundColor: ajustarLuz(acc.color, -25) }} />
            </Pieza>
          </>
        ) : null}
        {acc?.anclaje === "ojos" ? (
          <>
            <Pieza s={s} x={CX - 17} y={20} w={15} h={10} color={ajustarLuz(acc.color, -10)} r={5} borde="#00000055" sombra={false} />
            <Pieza s={s} x={CX + 2} y={20} w={15} h={10} color={ajustarLuz(acc.color, -10)} r={5} borde="#00000055" sombra={false} />
            <Pieza s={s} x={CX - 3} y={23} w={6} h={2} color="#222" r={1} sombra={false} />
          </>
        ) : null}
        {acc?.anclaje === "cadera" ? (
          <>
            <Pieza s={s} x={CX - 6} y={52} w={2.5} h={150} color={ajustarLuz(acc.color, -18)} rot={-17} sombra={false} />
            <Pieza s={s} x={CX + S.cadera / 2 - 2} y={182} w={32} h={26} color={acc.color} radios={[6, 6, 8, 8]}>
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8 * s, backgroundColor: ajustarLuz(acc.color, -12) }} />
            </Pieza>
          </>
        ) : null}
        {acc?.anclaje === "hombro" ? (
          <>
            <Pieza s={s} x={hombroX + 12} y={56} w={7} h={74} color={acc.color} r={3} />
            <Pieza s={s} x={CX + S.hombros / 2 - 19} y={56} w={7} h={74} color={acc.color} r={3} />
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  luz: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "12%",
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  sombra: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.16)",
  },
  halo: {
    position: "absolute",
    backgroundColor: "rgba(198,168,255,0.07)",
  },
  piso: {
    position: "absolute",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  brilloCabeza: {
    position: "absolute",
    backgroundColor: "rgba(255,255,255,0.14)",
  },
});
