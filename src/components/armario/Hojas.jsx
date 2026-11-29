import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ACENTO, ETIQUETAS_VALORACION } from "../../armario/catalogo";
import { buscarCiudades } from "../../armario/clima";
import { calcularPaleta, describirEjes, PALETAS, PREGUNTAS } from "../../armario/colorimetria";
import { colors } from "../../constants/colors";
import { BottomSheet } from "../BottomSheet";
import { Campo } from "../Campo";
import { BotonAccion, Chip, Estrellas, Muestra, vibrar } from "./ui";

// ---------------------------------------------------------------------------
// Paleta: grilla de colores favorecedores + los que conviene evitar
// ---------------------------------------------------------------------------

export function GrillaPaleta({ paleta, tam = 34 }) {
  if (!paleta) return null;
  return (
    <View>
      <View style={styles.grilla}>
        {paleta.favorecedores.map((c) => (
          <View key={c.hex} style={{ alignItems: "center", width: tam + 18 }}>
            <Muestra hex={c.hex} tam={tam} />
            <Text style={styles.nombreColor} numberOfLines={2}>
              {c.nombre}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.subLabel}>Mejor evitar cerca de la cara</Text>
      <View style={styles.grilla}>
        {paleta.evitar.map((c) => (
          <View key={c.hex} style={{ alignItems: "center", width: tam + 18, opacity: 0.75 }}>
            <View>
              <Muestra hex={c.hex} tam={tam - 6} />
              <View style={styles.tachado} />
            </View>
            <Text style={styles.nombreColor} numberOfLines={2}>
              {c.nombre}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Test de colorimetría (8 preguntas, una por pantalla)
// ---------------------------------------------------------------------------

export function TestColorimetria({ visible, onClose, onResultado }) {
  const [paso, setPaso] = useState(0);
  const [respuestas, setRespuestas] = useState({});
  const [manual, setManual] = useState(false);
  const total = PREGUNTAS.length;
  const terminado = paso >= total;
  const resultado = terminado ? calcularPaleta(respuestas) : null;

  function reiniciar() {
    setPaso(0);
    setRespuestas({});
    setManual(false);
  }

  function cerrar() {
    reiniciar();
    onClose();
  }

  function responder(i) {
    vibrar();
    setRespuestas((r) => ({ ...r, [PREGUNTAS[paso].id]: i }));
    setPaso((p) => p + 1);
  }

  function aceptar(paleta, ejes) {
    onResultado({ paletaId: paleta.id, ejesColorimetria: ejes || null });
    vibrar("exito");
    cerrar();
  }

  const p = PREGUNTAS[paso];
  return (
    <BottomSheet visible={visible} onClose={cerrar} style={{ maxHeight: "92%" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {manual ? (
          <>
            <Text style={styles.titulo}>Elige tu paleta</Text>
            <Text style={styles.ayuda}>Si ya tuviste una asesoría de color, elígela directo.</Text>
            {PALETAS.map((pal) => (
              <Pressable key={pal.id} style={styles.filaPaleta} onPress={() => aceptar(pal)} accessibilityRole="button" accessibilityLabel={pal.nombre}>
                <Text style={styles.filaPaletaTexto}>{pal.nombre}</Text>
                <View style={{ flexDirection: "row" }}>
                  {pal.favorecedores.slice(0, 6).map((c, i) => (
                    <View key={c.hex} style={[styles.miniMuestra, { backgroundColor: c.hex, marginLeft: i ? -6 : 0 }]} />
                  ))}
                </View>
              </Pressable>
            ))}
          </>
        ) : !terminado ? (
          <>
            <View style={styles.progreso}>
              {PREGUNTAS.map((q, i) => (
                <View key={q.id} style={[styles.progresoSeg, i <= paso && { backgroundColor: ACENTO }]} />
              ))}
            </View>
            <Text style={styles.contador}>
              Pregunta {paso + 1} de {total}
            </Text>
            <Text style={styles.titulo}>{p.titulo}</Text>
            {p.ayuda ? <Text style={styles.ayuda}>{p.ayuda}</Text> : null}
            <View style={styles.opciones}>
              {p.opciones.map((o, i) => (
                <Pressable
                  key={o.texto}
                  onPress={() => responder(i)}
                  style={({ pressed }) => [styles.opcion, pressed && { borderColor: ACENTO }]}
                  accessibilityRole="button"
                  accessibilityLabel={o.texto}
                >
                  <View style={[styles.opcionMuestra, { backgroundColor: o.muestra }]} />
                  <Text style={styles.opcionTexto}>{o.texto}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
            <View style={styles.pie}>
              {paso > 0 ? (
                <Pressable onPress={() => setPaso(paso - 1)} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.link}>← Anterior</Text>
                </Pressable>
              ) : (
                <View />
              )}
              <Pressable onPress={() => setManual(true)} hitSlop={10} accessibilityRole="button">
                <Text style={styles.link}>Ya sé mi paleta</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.contador}>Tu resultado</Text>
            <Text style={[styles.titulo, { fontSize: 26 }]}>{resultado.paleta.nombre}</Text>
            <Text style={styles.ayuda}>{describirEjes(resultado.ejes)}</Text>
            <View style={{ marginTop: 14 }}>
              <GrillaPaleta paleta={resultado.paleta} />
            </View>
            <Text style={styles.nota}>
              Es un punto de partida, no un diagnóstico. Si no te convence, prueba una cercana:
            </Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {resultado.alternativas.map((a) => (
                <Chip key={a.id} compacto texto={a.nombre} onPress={() => aceptar(a, resultado.ejes)} />
              ))}
            </View>
            <View style={{ gap: 10, marginTop: 20 }}>
              <BotonAccion titulo="Usar esta paleta" icono="sparkles" onPress={() => aceptar(resultado.paleta, resultado.ejes)} />
              <BotonAccion titulo="Repetir el test" variante="oscuro" onPress={reiniciar} />
            </View>
          </>
        )}
        <Pressable onPress={cerrar} style={styles.cancelar} accessibilityRole="button">
          <Text style={styles.cancelarTexto}>Cerrar</Text>
        </Pressable>
      </ScrollView>
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// Buscador de ciudad (para el clima)
// ---------------------------------------------------------------------------

export function BuscadorCiudad({ visible, onClose, onElegir }) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState("");

  async function buscar() {
    setBuscando(true);
    setError("");
    try {
      const r = await buscarCiudades(texto);
      setResultados(r);
      if (r.length === 0) setError("No encontré esa ciudad. Prueba con otro nombre.");
    } catch {
      setError("Sin conexión. Inténtalo de nuevo en un momento.");
    } finally {
      setBuscando(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo="¿Dónde estás?" style={{ maxHeight: "85%" }}>
      <Text style={styles.ayuda}>Solo se usa para el clima del día. No pedimos tu ubicación exacta.</Text>
      <Campo
        placeholder="Ej: Pasto, Bogotá, Medellín…"
        value={texto}
        onChangeText={setTexto}
        onSubmitEditing={buscar}
        returnKeyType="search"
        autoFocus
      />
      <BotonAccion titulo="Buscar" icono="search" onPress={buscar} deshabilitado={texto.trim().length < 2 || buscando} />
      {buscando ? <ActivityIndicator color={ACENTO} style={{ marginTop: 16 }} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <ScrollView style={{ marginTop: 10 }} keyboardShouldPersistTaps="handled">
        {resultados.map((c) => (
          <Pressable
            key={`${c.lat},${c.lon}`}
            style={styles.filaCiudad}
            onPress={() => {
              vibrar("exito");
              onElegir(c);
              setResultados([]);
              setTexto("");
            }}
            accessibilityRole="button"
            accessibilityLabel={`${c.nombre}, ${c.region}`}
          >
            <Ionicons name="location-outline" size={18} color={ACENTO} />
            <View style={{ flex: 1 }}>
              <Text style={styles.filaPaletaTexto}>{c.nombre}</Text>
              <Text style={styles.ayuda}>{c.region}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable onPress={onClose} style={styles.cancelar} accessibilityRole="button">
        <Text style={styles.cancelarTexto}>Cancelar</Text>
      </Pressable>
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// Valoración rápida después de "Lo usaré hoy"
// ---------------------------------------------------------------------------

export function HojaValoracion({ visible, onClose, onEnviar }) {
  const [estrellas, setEstrellas] = useState(0);
  const [etiquetas, setEtiquetas] = useState([]);

  function cerrar() {
    setEstrellas(0);
    setEtiquetas([]);
    onClose();
  }

  return (
    <BottomSheet visible={visible} onClose={cerrar} titulo="¿Qué tal el outfit?">
      <Text style={[styles.ayuda, { marginBottom: 16 }]}>Con tus valoraciones la recomendación aprende lo que te gusta.</Text>
      <Estrellas valor={estrellas} onChange={setEstrellas} tam={38} />
      <View style={[styles.grilla, { marginTop: 18, justifyContent: "center" }]}>
        {ETIQUETAS_VALORACION.map((e) => {
          const activo = etiquetas.includes(e.id);
          return (
            <Chip
              key={e.id}
              compacto
              texto={e.nombre}
              activo={activo}
              onPress={() => setEtiquetas((l) => (activo ? l.filter((x) => x !== e.id) : [...l, e.id]))}
            />
          );
        })}
      </View>
      <View style={{ gap: 10, marginTop: 22 }}>
        <BotonAccion
          titulo="Enviar"
          icono="send"
          deshabilitado={estrellas === 0}
          onPress={async () => {
            await onEnviar({ estrellas, etiquetas });
            cerrar();
          }}
        />
        <Pressable onPress={cerrar} style={styles.cancelar} accessibilityRole="button">
          <Text style={styles.cancelarTexto}>Ahora no</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// "Hoy me siento bajoneado": acompañar o levantar (se pregunta una vez)
// ---------------------------------------------------------------------------

export function HojaBajoneado({ visible, onElegir }) {
  const op = [
    { id: "ACOMPANAR", titulo: "Algo cómodo", sub: "Neutros suaves y prendas que no exigen nada", icono: "cafe-outline" },
    { id: "LEVANTAR", titulo: "Algo que me suba el ánimo", sub: "Base cómoda + un acento de color cálido", icono: "sunny-outline" },
  ];
  return (
    <BottomSheet visible={visible} onClose={() => onElegir("ACOMPANAR")} titulo="¿Qué te provoca hoy?">
      {op.map((o) => (
        <Pressable key={o.id} style={styles.opcion} onPress={() => onElegir(o.id)} accessibilityRole="button" accessibilityLabel={o.titulo}>
          <Ionicons name={o.icono} size={22} color={ACENTO} />
          <View style={{ flex: 1 }}>
            <Text style={styles.opcionTexto}>{o.titulo}</Text>
            <Text style={styles.ayuda}>{o.sub}</Text>
          </View>
        </Pressable>
      ))}
      <Text style={[styles.nota, { textAlign: "center" }]}>Lo recordamos. Puedes cambiarlo en Estilo.</Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  grilla: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  nombreColor: { color: colors.textMuted, fontSize: 9, textAlign: "center", marginTop: 4, marginBottom: 6 },
  subLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginTop: 10, marginBottom: 8 },
  tachado: {
    position: "absolute",
    left: -2,
    right: -2,
    top: "48%",
    height: 2,
    backgroundColor: colors.danger,
    transform: [{ rotate: "-35deg" }],
  },
  titulo: { color: colors.text, fontSize: 21, fontWeight: "800", marginTop: 6 },
  ayuda: { color: colors.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 18 },
  contador: { color: ACENTO, fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", marginTop: 10 },
  progreso: { flexDirection: "row", gap: 4 },
  progresoSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.input },
  opciones: { gap: 10, marginTop: 18 },
  opcion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: "transparent",
    minHeight: 56,
    marginBottom: 10,
  },
  opcionMuestra: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  opcionTexto: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
  pie: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  link: { color: ACENTO, fontSize: 13, fontWeight: "600" },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 16, marginBottom: 10, lineHeight: 17 },
  filaPaleta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filaPaletaTexto: { color: colors.text, fontSize: 15, fontWeight: "600" },
  miniMuestra: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.card },
  filaCiudad: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  error: { color: colors.warning, fontSize: 13, marginTop: 12 },
  cancelar: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 6 },
  cancelarTexto: { color: colors.textSecondary, fontSize: 14 },
});
