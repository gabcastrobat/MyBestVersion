import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ACENTO, ANIMOS, OCASIONES } from "../../armario/catalogo";
import { PRENDAS_EJEMPLO } from "../../armario/ejemplos";
import { claveOutfit, outfitDesdeIds, puntuar, recomendar } from "../../armario/motor";
import { colors } from "../../constants/colors";
import { fechaLocal } from "../../utils/fechas";
import { HojaBajoneado, HojaValoracion } from "./Hojas";
import { Maniqui } from "./Maniqui";
import { TarjetaClima, TarjetaOutfit } from "./Tarjetas";
import { BotonAccion, Chip, FilaChips, Titulo, vibrar } from "./ui";

function saludo() {
  const h = new Date().getHours();
  if (h < 5) return "Buenas noches";
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
}

export function TabHoy({ armario, analisis, paleta, acciones }) {
  const { prendas, historial, valoraciones, ajustes, clima, favoritos } = armario;
  const [animo, setAnimo] = useState(null);
  const [ocasion, setOcasion] = useState(null);
  const [indice, setIndice] = useState(0);
  const [verValorar, setVerValorar] = useState(false);
  const [preguntarBajoneado, setPreguntarBajoneado] = useState(false);

  const contexto = useMemo(
    () => ({ clima, analisis, paleta, animo, ocasion, historial, valoraciones, ajustes }),
    [clima, analisis, paleta, animo, ocasion, historial, valoraciones, ajustes],
  );

  const { outfits, faltan } = useMemo(() => {
    if (!analisis) return { outfits: [], faltan: [] };
    return recomendar(prendas, contexto);
  }, [prendas, contexto, analisis]);

  const hoy = fechaLocal();
  const usoHoy = historial.find((h) => h.dia === hoy);
  const outfitDeHoy = useMemo(() => {
    if (!usoHoy || !analisis) return null;
    const o = outfitDesdeIds(usoHoy.prendaIds, prendas);
    return o ? puntuar(o, contexto) : null;
  }, [usoHoy, prendas, contexto, analisis]);

  const actual = outfits.length ? outfits[indice % outfits.length] : null;
  const esFavorito = (o) => !!o && favoritos.some((f) => f.clave === (o.id || claveOutfit(o.lista)));

  function elegirAnimo(id) {
    const nuevo = animo === id ? null : id;
    setAnimo(nuevo);
    setIndice(0);
    if (nuevo === "BAJONEADO" && !ajustes.modoBajoneado) setPreguntarBajoneado(true);
  }

  async function usarHoy() {
    await armario.usar(actual, { clima, animo, ocasion, fueRecomendado: indice === 0 });
    vibrar("exito");
    setVerValorar(true);
  }

  const vacio = faltan.length > 0;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.saludo}>{saludo()} ✨</Text>
        <Text style={styles.h1}>{usoHoy ? "Hoy llevas" : "Tu outfit de hoy"}</Text>
      </View>

      <TarjetaClima
        clima={clima}
        analisis={analisis}
        ciudad={ajustes.ciudad}
        cargando={armario.cargandoClima}
        onCiudad={acciones.elegirCiudad}
        onRefrescar={() => armario.refrescarClima(true)}
      />

      {vacio ? (
        <Bienvenida faltan={faltan} armario={armario} acciones={acciones} paleta={paleta} />
      ) : usoHoy && outfitDeHoy ? (
        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
          <TarjetaOutfit outfit={outfitDeHoy} ajustes={ajustes} etiqueta="Elegido hoy" esFavorito={esFavorito(outfitDeHoy)} onFavorito={armario.favorito} />
          <View style={styles.botones}>
            <BotonAccion titulo="Valorar" icono="star-outline" variante="oscuro" style={{ flex: 1 }} onPress={() => setVerValorar(true)} />
            <BotonAccion
              titulo="Cambiar"
              icono="swap-horizontal"
              variante="oscuro"
              style={{ flex: 1 }}
              onPress={() => acciones.irA("carrusel")}
            />
          </View>
        </View>
      ) : (
        <>
          <Titulo>¿Cómo te sientes hoy?</Titulo>
          <FilaChips>
            {ANIMOS.map((a) => (
              <Chip key={a.id} emoji={a.emoji} texto={a.nombre} activo={animo === a.id} onPress={() => elegirAnimo(a.id)} />
            ))}
          </FilaChips>
          <Titulo>¿Para dónde vas?</Titulo>
          <FilaChips>
            {OCASIONES.map((o) => (
              <Chip
                key={o.id}
                icono={o.icono}
                texto={o.nombre}
                activo={ocasion === o.id}
                onPress={() => {
                  setOcasion(ocasion === o.id ? null : o.id);
                  setIndice(0);
                }}
              />
            ))}
          </FilaChips>

          <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
            {actual ? (
              <>
                <TarjetaOutfit
                  outfit={actual}
                  ajustes={ajustes}
                  etiqueta={indice % outfits.length === 0 ? "Outfit del día" : `Opción ${(indice % outfits.length) + 1} de ${outfits.length}`}
                  esFavorito={esFavorito(actual)}
                  onFavorito={armario.favorito}
                />
                {actual.relajado ? (
                  <Text style={styles.nota}>No encontré un outfit perfecto para esa ocasión; este es el más cercano.</Text>
                ) : null}
                <View style={styles.botones}>
                  <BotonAccion titulo="Lo usaré hoy" icono="checkmark-circle" style={{ flex: 1.3 }} onPress={usarHoy} />
                  <BotonAccion
                    titulo="Otra opción"
                    icono="shuffle"
                    variante="oscuro"
                    style={{ flex: 1 }}
                    deshabilitado={outfits.length < 2}
                    onPress={() => {
                      vibrar();
                      setIndice((i) => i + 1);
                    }}
                  />
                </View>
                <Pressable onPress={() => acciones.irA("armar")} style={styles.armarYo} accessibilityRole="button">
                  <Ionicons name="hand-left-outline" size={15} color={ACENTO} />
                  <Text style={styles.armarYoTexto}>Prefiero armarlo yo</Text>
                </Pressable>
              </>
            ) : (
              <Text style={styles.nota}>No encontré combinaciones con estos filtros. Prueba quitando la ocasión.</Text>
            )}
          </View>
        </>
      )}

      <Text style={styles.atribucion}>Datos del clima: Open-Meteo.com (CC BY 4.0)</Text>

      <HojaValoracion
        visible={verValorar}
        onClose={() => setVerValorar(false)}
        onEnviar={({ estrellas, etiquetas }) =>
          armario.valorar({
            estrellas,
            etiquetas,
            prendaIds: (outfitDeHoy || actual)?.lista.map((p) => p.id) || [],
            clave: (outfitDeHoy || actual)?.id,
            contexto: "DESPUES_DE_USAR",
          })
        }
      />
      <HojaBajoneado
        visible={preguntarBajoneado}
        onElegir={(modo) => {
          armario.ajustar({ modoBajoneado: modo });
          setPreguntarBajoneado(false);
        }}
      />
    </ScrollView>
  );
}

/** Primer uso: checklist para dejar el módulo listo, con maniquí de muestra. */
function Bienvenida({ faltan, armario, acciones, paleta }) {
  const { ajustes, prendas } = armario;
  const pasos = [
    { ok: !!ajustes.ciudad, texto: "Elige tu ciudad para el clima", accion: acciones.elegirCiudad, icono: "location-outline" },
    { ok: !!paleta, texto: "Descubre tu paleta de color (2 min)", accion: acciones.hacerTest, icono: "color-palette-outline" },
    { ok: faltan.length === 0, texto: `Agrega ${faltan.join(", ")}`, accion: acciones.nuevaPrenda, icono: "camera-outline" },
  ];
  return (
    <View style={styles.bienvenida}>
      <View style={styles.bienvenidaTop}>
        <Maniqui silueta={ajustes.silueta} colorCuerpo={ajustes.colorManiqui} alto={210} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.bienvenidaTitulo}>Tu armario, tu clima, tus colores</Text>
          <Text style={styles.bienvenidaTexto}>
            Fotografía tu ropa y cada mañana te armo un outfit pensado para el clima de hoy, tu paleta y cómo te sientes.
          </Text>
          <Text style={[styles.bienvenidaTexto, { color: colors.textMuted }]}>Tus fotos nunca salen del teléfono.</Text>
        </View>
      </View>
      {pasos.map((p) => (
        <Pressable key={p.texto} style={styles.paso} onPress={p.accion} accessibilityRole="button" accessibilityLabel={p.texto}>
          <Ionicons name={p.ok ? "checkmark-circle" : p.icono} size={22} color={p.ok ? colors.success : ACENTO} />
          <Text style={[styles.pasoTexto, p.ok && { color: colors.textMuted, textDecorationLine: "line-through" }]}>{p.texto}</Text>
          {!p.ok ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
        </Pressable>
      ))}
      <View style={{ gap: 10, marginTop: 8 }}>
        <BotonAccion titulo="Agregar mi primera prenda" icono="add" onPress={acciones.nuevaPrenda} />
        {prendas.length === 0 ? (
          <BotonAccion
            titulo="Probar con un armario de ejemplo"
            icono="flask-outline"
            variante="oscuro"
            onPress={() => {
              vibrar("exito");
              armario.cargarEjemplos(PRENDAS_EJEMPLO);
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 48 },
  hero: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  saludo: { color: colors.textSecondary, fontSize: 14 },
  h1: { color: colors.text, fontSize: 30, fontWeight: "800", letterSpacing: -0.5, marginTop: 2 },
  botones: { flexDirection: "row", gap: 10, marginTop: 12 },
  armarYo: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, marginTop: 4 },
  armarYoTexto: { color: ACENTO, fontSize: 14, fontWeight: "600" },
  nota: { color: colors.textMuted, fontSize: 13, marginTop: 10, textAlign: "center", lineHeight: 18 },
  atribucion: { color: "#555", fontSize: 10, textAlign: "center", marginTop: 26 },
  bienvenida: {
    margin: 16,
    padding: 16,
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#2a2a2a",
    gap: 4,
  },
  bienvenidaTop: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  bienvenidaTitulo: { color: colors.text, fontSize: 20, fontWeight: "800", lineHeight: 25 },
  bienvenidaTexto: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  paso: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    minHeight: 48,
  },
  pasoTexto: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "500" },
});
