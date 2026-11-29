import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ACENTO, ESTADOS, MUESTRAS, ORDEN_TIPOS, PATRONES, TEMPORADAS, TIPOS } from "../../armario/catalogo";
import { esNeutro } from "../../armario/color";
import { extraerColores, guardarFoto } from "../../armario/imagenes";
import { colors } from "../../constants/colors";
import { BottomSheet } from "../BottomSheet";
import { Campo } from "../Campo";
import { BotonAccion, Chip, Escala, MiniPrenda, Muestra, vibrar } from "./ui";

function inicial(prenda) {
  if (prenda) return { ...prenda };
  return {
    tipo: null,
    subtipo: null,
    nombre: "",
    foto: null,
    colores: [],
    colorPrincipal: null,
    patron: "LISO",
    abrigo: null,
    formalidad: null,
    impermeable: null,
    temporadas: [],
    estado: "ACTIVA",
  };
}

/**
 * Hoja para agregar o editar una prenda: foto → colores detectados →
 * tipo, patrón, abrigo y formalidad (todo editable: el usuario corrige).
 */
export function PrendaEditor({ visible, prenda, onClose, onGuardar, onEliminar }) {
  const [form, setForm] = useState(() => inicial(prenda));
  const [analizando, setAnalizando] = useState(false);
  const [verPaleta, setVerPaleta] = useState(false);
  const [error, setError] = useState("");
  // El padre le cambia la `key` al abrirlo: así el formulario arranca limpio.
  const fotoOriginal = prenda ? prenda.foto : null;

  const set = (cambios) => setForm((f) => ({ ...f, ...cambios }));
  const tipoDef = form.tipo ? TIPOS[form.tipo] : null;
  const sub = tipoDef && form.subtipo ? tipoDef.subtipos[form.subtipo] : null;

  async function elegirFoto(origen) {
    try {
      const opciones = { mediaTypes: ["images"], allowsEditing: true, aspect: [3, 4], quality: 0.85 };
      let res;
      if (origen === "camara") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permiso requerido", "Necesitamos la cámara para fotografiar tu prenda.");
          return;
        }
        res = await ImagePicker.launchCameraAsync(opciones);
      } else {
        if (Platform.OS !== "web") {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== "granted") {
            Alert.alert("Permiso requerido", "Necesitamos acceso a tu galería.");
            return;
          }
        }
        res = await ImagePicker.launchImageLibraryAsync(opciones);
      }
      if (res.canceled) return;
      const uri = res.assets[0].uri;
      set({ foto: uri });
      setAnalizando(true);
      const detectados = await extraerColores(uri);
      setAnalizando(false);
      if (detectados.length) {
        set({ foto: uri, colores: detectados, colorPrincipal: detectados[0].hex });
        vibrar("exito");
      } else {
        setVerPaleta(true);
      }
    } catch (e) {
      setAnalizando(false);
      console.log("Error con la foto:", e);
    }
  }

  function elegirTipo(id) {
    const primero = Object.keys(TIPOS[id].subtipos)[0];
    set({ tipo: id, subtipo: primero, abrigo: null, formalidad: null, impermeable: null });
    setError("");
  }

  function elegirColor(hex) {
    const yaEsta = form.colores.some((c) => c.hex === hex);
    const colores = yaEsta ? form.colores : [{ hex, proporcion: 1 }, ...form.colores].slice(0, 5);
    set({ colores, colorPrincipal: hex });
  }

  async function guardar() {
    if (!form.tipo) {
      setError("Elige qué tipo de prenda es.");
      return;
    }
    if (!form.colorPrincipal) {
      setError("Elige el color principal.");
      setVerPaleta(true);
      return;
    }
    const id = form.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let foto = form.foto;
    if (foto && foto !== fotoOriginal) foto = await guardarFoto(foto, id);
    // El color principal va primero en la lista
    const colores = [
      form.colores.find((c) => c.hex === form.colorPrincipal) || { hex: form.colorPrincipal, proporcion: 1 },
      ...form.colores.filter((c) => c.hex !== form.colorPrincipal),
    ];
    await onGuardar({
      ...form,
      id,
      foto,
      colores,
      abrigo: form.abrigo ?? sub?.abrigo ?? 2,
      formalidad: form.formalidad ?? sub?.formalidad ?? 2,
      impermeable: form.impermeable ?? !!sub?.impermeable,
      nombre: form.nombre.trim(),
      corregidaPorUsuario: true,
    });
    vibrar("exito");
    onClose();
  }

  function confirmarEliminar() {
    const hacer = async () => {
      await onEliminar(prenda?.id);
      onClose();
    };
    if (Platform.OS === "web") {
      if (window.confirm("¿Eliminar esta prenda?")) hacer();
      return;
    }
    Alert.alert("Eliminar prenda", "Se borra del armario y de tus outfits.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: hacer },
    ]);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} titulo={prenda ? "Editar prenda" : "Nueva prenda"} style={{ maxHeight: "92%" }}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Foto */}
        <View style={styles.fotoFila}>
          {form.foto ? (
            <View style={styles.fotoBox}>
              <Image source={{ uri: form.foto }} style={StyleSheet.absoluteFill} contentFit="cover" />
              {analizando ? (
                <View style={styles.analizando}>
                  <ActivityIndicator color={ACENTO} />
                  <Text style={styles.analizandoTexto}>Leyendo colores…</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={[styles.fotoBox, styles.fotoVacia]}>
              {form.tipo && form.colorPrincipal ? (
                <MiniPrenda prenda={form} tam={86} radio={20} />
              ) : (
                <Ionicons name="shirt-outline" size={40} color={colors.textMuted} />
              )}
            </View>
          )}
          <View style={{ flex: 1, gap: 8 }}>
            <BotonAccion titulo="Tomar foto" icono="camera-outline" variante="acento" onPress={() => elegirFoto("camara")} />
            <BotonAccion titulo="Desde galería" icono="images-outline" variante="oscuro" onPress={() => elegirFoto("galeria")} />
          </View>
        </View>
        <Text style={styles.tip}>
          Tip: extiéndela sobre una superficie lisa de color distinto, de frente y con luz de día. La foto no sale de tu teléfono.
        </Text>

        {/* Tipo */}
        <Text style={styles.label}>¿Qué es?</Text>
        <View style={styles.tiposGrid}>
          {ORDEN_TIPOS.map((id) => {
            const activo = form.tipo === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  vibrar();
                  elegirTipo(id);
                }}
                style={[styles.tipoBtn, activo && styles.tipoBtnActivo]}
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
                accessibilityLabel={TIPOS[id].nombre}
              >
                <MiniPrenda prenda={{ tipo: id, colorPrincipal: activo ? "#1d1d1d" : "#2a2a2a" }} tam={34} radio={10} />
                <Text style={[styles.tipoTexto, activo && { color: "#111" }]}>{TIPOS[id].nombre}</Text>
              </Pressable>
            );
          })}
        </View>
        {tipoDef ? (
          <View style={styles.wrap}>
            {Object.entries(tipoDef.subtipos).map(([id, s]) => (
              <Chip key={id} compacto texto={s.nombre} activo={form.subtipo === id} onPress={() => set({ subtipo: id, abrigo: null, formalidad: null, impermeable: null })} />
            ))}
          </View>
        ) : null}

        <Campo label="Nombre (opcional)" placeholder={sub ? `Ej: ${sub.nombre} favorita` : "Ej: Mi jean favorito"} value={form.nombre} onChangeText={(t) => set({ nombre: t })} maxLength={40} />

        {/* Colores */}
        <View style={styles.labelFila}>
          <Text style={styles.label}>Color principal</Text>
          <Pressable onPress={() => setVerPaleta((v) => !v)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>{verPaleta ? "Ocultar paleta" : "Elegir otro"}</Text>
          </Pressable>
        </View>
        {form.colores.length ? (
          <View style={styles.wrap}>
            {form.colores.map((c) => (
              <View key={c.hex} style={{ alignItems: "center", gap: 4 }}>
                <Muestra hex={c.hex} tam={40} activo={form.colorPrincipal === c.hex} onPress={() => set({ colorPrincipal: c.hex })} />
                <Text style={styles.prop}>{c.proporcion < 1 ? `${Math.round(c.proporcion * 100)}%` : ""}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.tip}>Con foto los detecto solo. También puedes elegirlo a mano.</Text>
        )}
        {verPaleta ? (
          <View style={[styles.wrap, { marginTop: 8 }]}>
            {MUESTRAS.map((hex) => (
              <Muestra key={hex} hex={hex} tam={34} activo={form.colorPrincipal === hex} onPress={() => elegirColor(hex)} />
            ))}
          </View>
        ) : null}
        {form.colorPrincipal ? (
          <Text style={styles.tip}>
            {form.colorPrincipal} · {esNeutro(form.colorPrincipal) ? "neutro: combina con todo" : "color de acento"}
          </Text>
        ) : null}

        <Text style={styles.label}>Patrón</Text>
        <View style={styles.wrap}>
          {PATRONES.map((p) => (
            <Chip key={p.id} compacto texto={p.nombre} activo={form.patron === p.id} onPress={() => set({ patron: p.id })} />
          ))}
        </View>

        {form.tipo ? (
          <>
            <Text style={styles.label}>¿Qué tanto abriga?</Text>
            <Escala valor={form.abrigo ?? sub?.abrigo ?? 2} onChange={(n) => set({ abrigo: n })} icono="flame-outline" etiquetas={["Fresca", "Muy abrigada"]} />
            <Text style={styles.label}>Formalidad</Text>
            <Escala valor={form.formalidad ?? sub?.formalidad ?? 2} onChange={(n) => set({ formalidad: n })} icono="ribbon-outline" etiquetas={["Casual", "Elegante"]} />
            <View style={[styles.wrap, { marginTop: 14 }]}>
              <Chip
                icono="water-outline"
                texto="Impermeable"
                activo={form.impermeable ?? !!sub?.impermeable}
                onPress={() => set({ impermeable: !(form.impermeable ?? !!sub?.impermeable) })}
              />
            </View>
          </>
        ) : null}

        <Text style={styles.label}>Temporada de estilo (opcional)</Text>
        <View style={styles.wrap}>
          {TEMPORADAS.map((t) => {
            const activo = form.temporadas.includes(t.id);
            return (
              <Chip
                key={t.id}
                compacto
                icono={t.icono}
                texto={t.nombre}
                activo={activo}
                onPress={() =>
                  set({ temporadas: activo ? form.temporadas.filter((x) => x !== t.id) : [...form.temporadas, t.id] })
                }
              />
            );
          })}
        </View>

        {prenda ? (
          <>
            <Text style={styles.label}>Estado</Text>
            <View style={styles.wrap}>
              {ESTADOS.map((e) => (
                <Chip key={e.id} compacto texto={e.nombre} activo={form.estado === e.id} onPress={() => set({ estado: e.id })} />
              ))}
            </View>
          </>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={{ gap: 10, marginTop: 20, marginBottom: 8 }}>
          <BotonAccion titulo={prenda ? "Guardar cambios" : "Agregar al armario"} icono="checkmark" variante="claro" onPress={guardar} deshabilitado={analizando} />
          {prenda ? <BotonAccion titulo="Eliminar prenda" icono="trash-outline" variante="oscuro" onPress={confirmarEliminar} /> : null}
          <Pressable onPress={onClose} style={styles.cancelar} accessibilityRole="button">
            <Text style={styles.cancelarTexto}>Cancelar</Text>
          </Pressable>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  fotoFila: { flexDirection: "row", gap: 14, alignItems: "center" },
  fotoBox: {
    width: 110,
    height: 140,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.input,
  },
  fotoVacia: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#333", borderStyle: "dashed" },
  analizando: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  analizandoTexto: { color: colors.text, fontSize: 12 },
  tip: { color: colors.textMuted, fontSize: 12, marginTop: 8, lineHeight: 17 },
  label: { color: colors.textSecondary, fontSize: 13, marginTop: 18, marginBottom: 10, fontWeight: "600" },
  labelFila: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  link: { color: ACENTO, fontSize: 13, fontWeight: "600", marginTop: 8 },
  tiposGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tipoBtn: {
    width: "31%",
    flexGrow: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.input,
  },
  tipoBtnActivo: { backgroundColor: ACENTO },
  tipoTexto: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  prop: { color: colors.textMuted, fontSize: 10 },
  error: { color: colors.danger, fontSize: 13, marginTop: 14 },
  cancelar: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  cancelarTexto: { color: colors.textSecondary, fontSize: 14 },
});
