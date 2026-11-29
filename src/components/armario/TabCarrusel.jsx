import { useMemo, useState } from "react";
import { Animated, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ACENTO, ANIMOS, OCASIONES, TEMPORADAS } from "../../armario/catalogo";
import { claveOutfit, outfitDesdeIds, puntuar, recomendar, temporadaDe } from "../../armario/motor";
import { colors } from "../../constants/colors";
import { EstadoVacio } from "../EstadoVacio";
import { TarjetaOutfit } from "./Tarjetas";
import { BotonAccion, Chip, FilaChips, vibrar } from "./ui";

const GAP = 12;

export function TabCarrusel({ armario, analisis, paleta, acciones }) {
  const { prendas, historial, valoraciones, ajustes, clima, favoritos } = armario;
  const { width } = useWindowDimensions();
  const anchoTarjeta = Math.min(width - 48, 460);
  const paso = anchoTarjeta + GAP;
  const [temporada, setTemporada] = useState(null);
  const [animo, setAnimo] = useState(null);
  const [ocasion, setOcasion] = useState(null);
  const [soloFavoritos, setSoloFavoritos] = useState(false);
  const [actual, setActual] = useState(0);
  const [scrollX] = useState(() => new Animated.Value(0));

  const outfits = useMemo(() => {
    if (!analisis) return [];
    const contexto = { clima, analisis, paleta, animo, ocasion, historial, valoraciones, ajustes, n: 14 };
    let lista;
    if (soloFavoritos) {
      lista = favoritos
        .map((f) => outfitDesdeIds(f.prendaIds, prendas))
        .filter(Boolean)
        .map((o) => puntuar(o, contexto))
        .sort((a, b) => b.puntaje - a.puntaje);
    } else {
      lista = recomendar(prendas, contexto).outfits;
    }
    return temporada ? lista.filter((o) => temporadaDe(o) === temporada) : lista;
  }, [prendas, analisis, clima, paleta, animo, ocasion, historial, valoraciones, ajustes, favoritos, soloFavoritos, temporada]);

  const esFavorito = (o) => favoritos.some((f) => f.clave === (o.id || claveOutfit(o.lista)));
  const sel = outfits[Math.min(actual, outfits.length - 1)];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <View style={styles.filtros}>
        <FilaChips>
          <Chip icono="heart" texto="Favoritos" activo={soloFavoritos} color="#FF9E7A" onPress={() => setSoloFavoritos(!soloFavoritos)} />
          {TEMPORADAS.map((t) => (
            <Chip key={t.id} compacto icono={t.icono} texto={t.nombre} activo={temporada === t.id} onPress={() => setTemporada(temporada === t.id ? null : t.id)} />
          ))}
        </FilaChips>
        <FilaChips>
          {ANIMOS.map((a) => (
            <Chip key={a.id} compacto emoji={a.emoji} texto={a.nombre} activo={animo === a.id} onPress={() => setAnimo(animo === a.id ? null : a.id)} />
          ))}
        </FilaChips>
        <FilaChips>
          {OCASIONES.map((o) => (
            <Chip key={o.id} compacto icono={o.icono} texto={o.nombre} activo={ocasion === o.id} onPress={() => setOcasion(ocasion === o.id ? null : o.id)} />
          ))}
        </FilaChips>
      </View>

      {outfits.length === 0 ? (
        <View style={{ paddingHorizontal: 24 }}>
          <EstadoVacio
            icono={soloFavoritos ? "heart-outline" : "albums-outline"}
            titulo={soloFavoritos ? "Aún no tienes favoritos" : "Nada por aquí"}
            subtitulo={
              soloFavoritos
                ? "Toca el corazón de un outfit para guardarlo."
                : prendas.length
                  ? "Prueba con otros filtros."
                  : "Agrega prendas para ver tus outfits."
            }
          />
          {prendas.length === 0 ? (
            <BotonAccion titulo="Agregar prenda" icono="add" style={{ marginTop: 20 }} onPress={acciones.nuevaPrenda} />
          ) : null}
        </View>
      ) : (
        <>
          <Text style={styles.contador}>
            {outfits.length} outfit{outfits.length === 1 ? "" : "s"} · desliza
          </Text>
          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={paso}
            decelerationRate="fast"
            disableIntervalMomentum
            contentContainerStyle={{ paddingHorizontal: (width - anchoTarjeta) / 2, gap: GAP }}
            scrollEventThrottle={16}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
              useNativeDriver: true,
              listener: (e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / paso);
                if (i !== actual && i >= 0 && i < outfits.length) {
                  setActual(i);
                  vibrar();
                }
              },
            })}
          >
            {outfits.map((o, i) => {
              const rango = [(i - 1) * paso, i * paso, (i + 1) * paso];
              const escala = scrollX.interpolate({ inputRange: rango, outputRange: [0.9, 1, 0.9], extrapolate: "clamp" });
              const opacidad = scrollX.interpolate({ inputRange: rango, outputRange: [0.55, 1, 0.55], extrapolate: "clamp" });
              return (
                <Animated.View key={o.id} style={{ width: anchoTarjeta, transform: [{ scale: escala }], opacity: opacidad }}>
                  <TarjetaOutfit
                    outfit={o}
                    ajustes={ajustes}
                    variante="carrusel"
                    alto={300}
                    interactivo={false}
                    etiqueta={!soloFavoritos && i === 0 ? "Top del día" : null}
                    esFavorito={esFavorito(o)}
                    onFavorito={armario.favorito}
                  />
                </Animated.View>
              );
            })}
          </Animated.ScrollView>
          <View style={styles.puntos}>
            {outfits.map((o, i) => (
              <View key={o.id} style={[styles.punto, i === actual && styles.puntoActivo]} />
            ))}
          </View>
          {sel ? (
            <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
              <BotonAccion
                titulo="Lo usaré hoy"
                icono="checkmark-circle"
                onPress={async () => {
                  await armario.usar(sel, { clima, animo, ocasion, fueRecomendado: false });
                  vibrar("exito");
                  acciones.irA("hoy");
                }}
              />
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filtros: { gap: 8, paddingTop: 6, paddingBottom: 12 },
  contador: { color: colors.textMuted, fontSize: 12, textAlign: "center", marginBottom: 10 },
  puntos: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 14, flexWrap: "wrap", paddingHorizontal: 24 },
  punto: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#333" },
  puntoActivo: { width: 20, backgroundColor: ACENTO },
});
