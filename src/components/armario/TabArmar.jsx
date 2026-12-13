import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ACENTO, ACENTO_2, enCatalogo, nombrePrenda, ORDEN_TIPOS, TIPOS } from "../../armario/catalogo";
import { PRENDAS_EJEMPLO } from "../../armario/ejemplos";
import {
  ANALISIS_NEUTRO,
  claveOutfit,
  diagnosticoManual,
  outfitDesdePuestos,
  outfitsConPrendas,
  PUESTOS,
  puestoDe,
  puntajeArmonia,
  puntuar,
} from "../../armario/motor";
import { colors } from "../../constants/colors";
import { Maniqui } from "./Maniqui";
import { Aparecer, FondoDegradado, TarjetaOutfit } from "./Tarjetas";
import { BotonAccion, Chip, FilaChips, MiniPrenda, Segmento, vibrar } from "./ui";

// Armar outfit: el usuario manda.
//  · "Yo lo armo": elige pieza por pieza y ve el maniquí vestirse en vivo.
//    La app solo opina (qué falta, qué choca), nunca decide.
//  · "Combíname": fija 2 o 3 prendas que quiere ponerse sí o sí y la app le
//    propone con qué completarlas.
// Los dos modos se pasan la pelota: lo que armas a mano lo puedes mandar a
// "Combíname", y una sugerencia la puedes terminar a mano.

export const BORRADOR_INICIAL = { modo: "MANUAL", puestos: {}, fijas: [] };

const MODOS = [
  { id: "MANUAL", nombre: "Yo lo armo", icono: "hand-left-outline" },
  { id: "COMBINAME", nombre: "Combíname", icono: "sparkles-outline" },
];
const MIN_FIJAS = 2;
const MAX_FIJAS = 3;

/**
 * @param {Object} borrador - { modo, puestos: { superior: id… }, fijas: id[] }
 *   vive en la pantalla para no perderse al cambiar de pestaña.
 */
export function TabArmar({ armario, analisis, paleta, acciones, borrador, setBorrador }) {
  const { prendas, ajustes, favoritos, clima, historial, valoraciones } = armario;
  const scroll = useRef(null);

  const disponibles = useMemo(() => prendas.filter((p) => (p.estado || "ACTIVA") === "ACTIVA" && enCatalogo(p)), [prendas]);
  const porId = useMemo(() => new Map(prendas.map((p) => [p.id, p])), [prendas]);
  const contexto = useMemo(
    () => ({ clima, analisis, paleta, historial, valoraciones, ajustes }),
    [clima, analisis, paleta, historial, valoraciones, ajustes],
  );

  // Ids → prendas (si alguna se borró, simplemente desaparece del borrador)
  const puestos = useMemo(() => {
    const out = {};
    Object.entries(borrador.puestos).forEach(([k, id]) => {
      const p = porId.get(id);
      if (p) out[k] = p;
    });
    return out;
  }, [borrador.puestos, porId]);
  const fijas = useMemo(() => borrador.fijas.map((id) => porId.get(id)).filter(Boolean), [borrador.fijas, porId]);

  const esFavorito = (o) => !!o && favoritos.some((f) => f.clave === (o.id || claveOutfit(o.lista)));
  const cambiar = (cambios) => setBorrador((b) => ({ ...b, ...cambios }));
  const arriba = () => scroll.current?.scrollTo({ y: 0, animated: true });

  async function usarHoy(outfit) {
    await armario.usar(outfit, { clima, fueRecomendado: false });
    vibrar("exito");
    acciones.irA("hoy");
  }

  if (!disponibles.length) {
    return (
      <View style={styles.vacio}>
        <View style={styles.vacioIcono}>
          <MaterialCommunityIcons name="hanger" size={34} color={ACENTO} />
        </View>
        <Text style={styles.vacioTitulo}>Primero, tu ropa</Text>
        <Text style={styles.vacioTexto}>
          {prendas.length
            ? "Todas tus prendas están lavando o archivadas. Activa alguna para armar outfits."
            : "Agrega unas cuantas prendas y aquí las combinas a tu gusto sobre el maniquí."}
        </Text>
        <BotonAccion titulo="Agregar prenda" icono="camera" onPress={acciones.nuevaPrenda} style={{ alignSelf: "stretch" }} />
        {prendas.length === 0 ? (
          <BotonAccion
            titulo="Probar con un armario de ejemplo"
            icono="flask-outline"
            variante="oscuro"
            style={{ alignSelf: "stretch" }}
            onPress={() => {
              vibrar("exito");
              armario.cargarEjemplos(PRENDAS_EJEMPLO);
            }}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.cabecera}>
        <Segmento opciones={MODOS} valor={borrador.modo} onChange={(modo) => cambiar({ modo })} />
      </View>

      {borrador.modo === "MANUAL" ? (
        <ModoManual
          disponibles={disponibles}
          puestos={puestos}
          contexto={contexto}
          ajustes={ajustes}
          esFavorito={esFavorito}
          onFavorito={armario.favorito}
          onPuesto={(id, prenda) =>
            setBorrador((b) => {
              const nuevos = { ...b.puestos };
              if (prenda) nuevos[id] = prenda.id;
              else delete nuevos[id];
              return { ...b, puestos: nuevos };
            })
          }
          onLimpiar={() => cambiar({ puestos: {} })}
          onUsar={usarHoy}
          onAgregar={acciones.nuevaPrenda}
          onCombiname={(ids) => cambiar({ modo: "COMBINAME", fijas: ids })}
        />
      ) : (
        <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
          <ModoCombiname
            prendas={prendas}
            disponibles={disponibles}
            fijas={fijas}
            contexto={contexto}
            ajustes={ajustes}
            esFavorito={esFavorito}
            onFavorito={armario.favorito}
            onFijas={(ids) => cambiar({ fijas: ids })}
            onUsar={usarHoy}
            onListo={arriba}
            onAjustar={(o) => {
              const nuevos = {};
              PUESTOS.forEach(({ id }) => {
                if (o[id]) nuevos[id] = o[id].id;
              });
              cambiar({ modo: "MANUAL", puestos: nuevos });
            }}
          />
        </ScrollView>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Yo lo armo
// ---------------------------------------------------------------------------

function nivelArmonia(o) {
  const v = puntajeArmonia(o);
  if (v >= 0.85)
    return {
      texto: "Combina muy bien",
      color: colors.success,
      icono: "checkmark-circle",
    };
  if (v >= 0.7)
    return {
      texto: "Combina",
      color: ACENTO,
      icono: "checkmark-circle-outline",
    };
  return { texto: "Arriesgado", color: colors.warning, icono: "flash-outline" };
}

function ModoManual({
  disponibles,
  puestos,
  contexto,
  ajustes,
  esFavorito,
  onFavorito,
  onPuesto,
  onLimpiar,
  onUsar,
  onAgregar,
  onCombiname,
}) {
  const primeroVacio = PUESTOS.find((p) => p.obligatorio && !puestos[p.id])?.id ?? null;
  const [abierto, setAbierto] = useState(primeroVacio);
  // Para llevar a la vista el puesto que se abre solo (flujo guiado)
  const scroll = useRef(null);
  const posiciones = useRef({});
  const [guiado, setGuiado] = useState(0);
  useEffect(() => {
    if (!guiado || !abierto) return undefined;
    // Espera a que el puesto anterior se cierre y todo se reacomode
    const t = setTimeout(() => {
      const y = posiciones.current[abierto];
      if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [guiado, abierto]);

  const opciones = useMemo(() => {
    const out = {};
    PUESTOS.forEach(({ id }) => (out[id] = []));
    disponibles.forEach((p) => {
      const puesto = puestoDe(p);
      if (puesto) out[puesto].push(p);
    });
    return out;
  }, [disponibles]);

  const outfit = useMemo(() => outfitDesdePuestos(puestos), [puestos]);
  const analisis = contexto.analisis;
  const puntuado = useMemo(
    () =>
      outfit.lista.length
        ? puntuar(outfit, {
            ...contexto,
            analisis: analisis || ANALISIS_NEUTRO,
          })
        : null,
    [outfit, contexto, analisis],
  );
  const diag = useMemo(() => diagnosticoManual(outfit, analisis), [outfit, analisis]);
  const n = outfit.lista.length;
  const armonia = n >= 2 ? nivelArmonia(outfit) : null;

  function elegir(puesto, prenda) {
    vibrar();
    onPuesto(puesto, prenda);
    if (!prenda) return;
    // Flujo guiado (sin obligar): salta al siguiente puesto obligatorio vacío
    const siguiente = PUESTOS.find((p) => p.obligatorio && p.id !== puesto && !puestos[p.id]);
    setAbierto(siguiente ? siguiente.id : null);
    if (siguiente) setGuiado((g) => g + 1);
  }

  // Lo que opina la app (nunca bloquea): primero lo que falta, luego avisos
  const notas = [
    ...(diag.faltan.length
      ? [{ icono: "ellipse-outline", texto: `Falta: ${diag.faltan.join(", ")}`, color: colors.textSecondary }]
      : []),
    ...diag.avisos.map((a) => ({ ...a, color: colors.warning })),
  ];
  if (n >= 2 && notas.length === 0) notas.push({ icono: "checkmark-done", texto: "Outfit completo", color: colors.success });

  return (
    <View style={{ flex: 1 }}>
      {/* Vista previa en vivo: queda fija mientras eliges las piezas */}
      <View style={styles.previewCaja}>
        <View style={styles.preview}>
          <FondoDegradado radio={22} />
          <View style={styles.previewManiqui}>
            <Maniqui
              outfit={outfit}
              silueta={ajustes.silueta}
              colorCuerpo={ajustes.colorManiqui}
              alto={186}
              interactivo={n > 0}
            />
          </View>
          <View style={styles.previewInfo} accessibilityLiveRegion="polite">
            {n === 0 ? (
              <>
                <Text style={styles.previewTitulo}>Lienzo en blanco</Text>
                <Text style={styles.previewTexto}>Tú eliges cada pieza; yo solo te aviso si algo choca.</Text>
              </>
            ) : (
              <Aparecer clave={outfit.id} style={{ gap: 8 }}>
                <Text style={styles.previewKicker}>
                  {n} pieza{n === 1 ? "" : "s"}
                </Text>
                {armonia ? (
                  <View style={[styles.pildora, { backgroundColor: `${armonia.color}22` }]}>
                    <Ionicons name={armonia.icono} size={14} color={armonia.color} />
                    <Text style={[styles.pildoraTexto, { color: armonia.color }]}>{armonia.texto}</Text>
                  </View>
                ) : null}
                {analisis && (puestos.superior || puestos.media) && puestos.inferior ? (
                  <Text style={styles.previewDato}>
                    <Text style={styles.previewDatoFuerte}>Abrigo </Text>
                    {puntuado.abrigo.toFixed(1)}/5 · hoy {analisis.abrigoRequerido}
                  </Text>
                ) : null}
                {notas.slice(0, 3).map((a) => (
                  <View key={a.texto} style={styles.diagFila}>
                    <Ionicons name={a.icono} size={13} color={a.color} style={{ marginTop: 1 }} />
                    <Text style={[styles.diagTexto, { color: a.color }]} numberOfLines={2}>
                      {a.texto}
                    </Text>
                  </View>
                ))}
              </Aparecer>
            )}
          </View>
        </View>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.manualScroll} showsVerticalScrollIndicator={false}>
        {/* Piezas */}
        <View style={styles.puestos}>
          {PUESTOS.map((p, i) => (
            <Puesto
              key={p.id}
              puesto={p}
              elegida={puestos[p.id]}
              opciones={opciones[p.id]}
              abierto={abierto === p.id}
              ultimo={i === PUESTOS.length - 1}
              outfit={outfit}
              onAbrir={() => {
                vibrar();
                setAbierto(abierto === p.id ? null : p.id);
              }}
              onElegir={(prenda) => elegir(p.id, prenda)}
              onAgregar={onAgregar}
              onLayout={(e) => (posiciones.current[p.id] = e.nativeEvent.layout.y)}
            />
          ))}
        </View>

        {/* Acciones */}
        <View style={styles.botones}>
          <BotonAccion
            titulo="Lo usaré hoy"
            icono="checkmark-circle"
            style={{ flex: 1.4 }}
            deshabilitado={n < 2}
            onPress={() => onUsar(outfit)}
          />
          <BotonAccion
            titulo={esFavorito(outfit) ? "Guardado" : "Guardar"}
            icono={esFavorito(outfit) ? "heart" : "heart-outline"}
            variante="oscuro"
            style={{ flex: 1 }}
            deshabilitado={n < 2}
            onPress={() => {
              vibrar("exito");
              onFavorito(outfit);
            }}
          />
        </View>
        {n < 2 ? <Text style={styles.nota}>Elige al menos 2 piezas para usarlo o guardarlo.</Text> : null}
        {n > 0 ? (
          <Pressable onPress={onLimpiar} style={styles.link} accessibilityRole="button">
            <Ionicons name="refresh" size={15} color={colors.textSecondary} />
            <Text style={styles.linkTexto}>Empezar de nuevo</Text>
          </Pressable>
        ) : null}

        {/* Puente hacia "Combíname" */}
        {n >= 1 && n <= MAX_FIJAS ? (
          <Pressable
            onPress={n >= MIN_FIJAS ? () => onCombiname(outfit.lista.map((p) => p.id)) : undefined}
            style={({ pressed }) => [styles.puente, n < MIN_FIJAS && { opacity: 0.6 }, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: n < MIN_FIJAS }}
            accessibilityLabel={
              n >= MIN_FIJAS ? `Completar el outfit con estas ${n} prendas` : "Elige una pieza más para que te sugiera el resto"
            }
          >
            <Ionicons name="sparkles" size={18} color={ACENTO} />
            <View style={{ flex: 1 }}>
              <Text style={styles.puenteTitulo}>¿Te trabaste?</Text>
              <Text style={styles.puenteTexto}>
                {n >= MIN_FIJAS
                  ? `Dejo fijas estas ${n} prendas y te sugiero con qué completarlas.`
                  : "Elige una pieza más y te sugiero con qué completarlas."}
              </Text>
            </View>
            {n >= MIN_FIJAS ? <Ionicons name="arrow-forward" size={18} color={ACENTO} /> : null}
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Puesto({ puesto, elegida, opciones, abierto, ultimo, outfit, onAbrir, onElegir, onAgregar, onLayout }) {
  // "Combina" = la opción sube (o mantiene alta) la armonía de lo ya elegido.
  // Es una pista, no un filtro: todas las prendas siguen disponibles.
  const otras = outfit.lista.filter((p) => p.id !== elegida?.id);
  const combina = useMemo(() => {
    if (!abierto || otras.length === 0) return new Set();
    const set = new Set();
    opciones.forEach((op) => {
      const prueba = outfitDesdePuestos({
        ...rolesDe(outfit),
        [puesto.id]: op,
      });
      if (puntajeArmonia(prueba) >= 0.85) set.add(op.id);
    });
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, opciones, outfit.id, puesto.id]);

  return (
    <View style={[!ultimo && styles.puestoBorde]} onLayout={onLayout}>
      <View style={styles.puestoFila}>
        <Pressable
          onPress={onAbrir}
          style={({ pressed }) => [styles.puestoPrincipal, pressed && { opacity: 0.75 }]}
          accessibilityRole="button"
          accessibilityState={{ expanded: abierto }}
          accessibilityLabel={`${puesto.nombre}${puesto.obligatorio ? "" : ", opcional"}: ${elegida ? nombrePrenda(elegida) : "sin elegir"}`}
          accessibilityHint={abierto ? "Cierra las opciones" : "Muestra tus prendas para este lugar"}
        >
          {elegida ? (
            <MiniPrenda prenda={elegida} tam={48} radio={13} />
          ) : (
            <View style={[styles.puestoVacio, puesto.obligatorio && { borderColor: "rgba(198,168,255,0.45)" }]}>
              <MaterialCommunityIcons name={puesto.icono} size={22} color={puesto.obligatorio ? ACENTO : colors.textMuted} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.puestoNombre}>
              {puesto.nombre}
              {!puesto.obligatorio ? <Text style={styles.opcional}> opcional</Text> : null}
            </Text>
            <Text style={[styles.puestoValor, elegida && { color: colors.text }]} numberOfLines={1}>
              {elegida ? nombrePrenda(elegida) : puesto.ayuda}
            </Text>
          </View>
          <Ionicons name={abierto ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
        </Pressable>
        {elegida ? (
          <Pressable
            onPress={() => onElegir(null)}
            hitSlop={10}
            style={styles.quitar}
            accessibilityRole="button"
            accessibilityLabel={`Quitar ${nombrePrenda(elegida)}`}
          >
            <Ionicons name="close" size={16} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {abierto ? (
        <Aparecer clave={puesto.id}>
          {opciones.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.opciones}>
              {opciones.map((op) => {
                const activa = elegida?.id === op.id;
                return (
                  <Pressable
                    key={op.id}
                    onPress={() => onElegir(activa ? null : op)}
                    style={({ pressed }) => [styles.opcion, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activa }}
                    accessibilityLabel={`${nombrePrenda(op)}${combina.has(op.id) ? ", combina con lo que llevas" : ""}`}
                  >
                    <View style={[styles.opcionMarco, activa && styles.opcionMarcoActivo]}>
                      <MiniPrenda prenda={op} tam={72} radio={14} />
                      {activa ? (
                        <View style={styles.check}>
                          <Ionicons name="checkmark" size={13} color="#111" />
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.opcionNombre, activa && { color: colors.text }]} numberOfLines={1}>
                      {nombrePrenda(op)}
                    </Text>
                    {combina.has(op.id) && !activa ? (
                      <View style={styles.combina}>
                        <Ionicons name="sparkles" size={9} color={ACENTO} />
                        <Text style={styles.combinaTexto}>combina</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.sinOpciones}>
              <Text style={styles.sinOpcionesTexto}>No tienes prendas activas para este lugar.</Text>
              <Pressable onPress={onAgregar} hitSlop={8} accessibilityRole="button">
                <Text style={styles.linkAcento}>Agregar</Text>
              </Pressable>
            </View>
          )}
        </Aparecer>
      ) : null}
    </View>
  );
}

function rolesDe(o) {
  const out = {};
  PUESTOS.forEach(({ id }) => {
    if (o[id]) out[id] = o[id];
  });
  return out;
}

// ---------------------------------------------------------------------------
// Combíname
// ---------------------------------------------------------------------------

function ModoCombiname({
  prendas,
  disponibles,
  fijas,
  contexto,
  ajustes,
  esFavorito,
  onFavorito,
  onFijas,
  onUsar,
  onListo,
  onAjustar,
}) {
  const { width } = useWindowDimensions();
  const [filtro, setFiltro] = useState("TODAS");
  const [aviso, setAviso] = useState("");
  const claveFijas = fijas.map((f) => f.id).join("|");
  const [sel, setSel] = useState({ clave: "", i: 0 });
  const actual = sel.clave === claveFijas ? sel.i : 0;

  const columnas = width > 700 ? 6 : 4;
  const tam = Math.floor((Math.min(width, 900) - 32 - (columnas - 1) * 10) / columnas);

  const listo = fijas.length >= MIN_FIJAS;
  const resultado = useMemo(
    () => (listo ? outfitsConPrendas(prendas, fijas, { ...contexto, n: 8 }) : null),
    // claveFijas resume `fijas`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listo, prendas, claveFijas, contexto],
  );
  const outfits = resultado?.outfits || [];
  const elegido = outfits[Math.min(actual, Math.max(0, outfits.length - 1))];
  const idsFijas = useMemo(() => new Set(fijas.map((f) => f.id)), [fijas]);

  const visibles = filtro === "TODAS" ? disponibles : disponibles.filter((p) => p.tipo === filtro);
  const tipos = ORDEN_TIPOS.filter((t) => disponibles.some((p) => p.tipo === t));

  function alternar(p) {
    const ids = fijas.map((f) => f.id);
    if (ids.includes(p.id)) {
      vibrar();
      setAviso("");
      onFijas(ids.filter((id) => id !== p.id));
      return;
    }
    const mismoLugar = fijas.find((f) => puestoDe(f) === puestoDe(p));
    if (mismoLugar) {
      vibrar();
      setAviso(`Cambié ${nombrePrenda(mismoLugar).toLowerCase()} por ${nombrePrenda(p).toLowerCase()}: va una por lugar.`);
      onFijas(ids.map((id) => (id === mismoLugar.id ? p.id : id)));
      return;
    }
    if (ids.length >= MAX_FIJAS) {
      vibrar();
      setAviso("Máximo 3 prendas. Suelta una para elegir otra.");
      return;
    }
    vibrar();
    setAviso("");
    onFijas([...ids, p.id]);
    // Al llegar a 2 aparecen las combinaciones arriba: se las mostramos
    if (ids.length + 1 === MIN_FIJAS) onListo();
  }

  const ayuda = [
    "Elige 2 o 3 prendas que quieras ponerte sí o sí.",
    "Una más y te muestro qué les combina.",
    "¡Listo! Si quieres, fija una tercera.",
    "Tienes 3 fijas. Toca una para soltarla.",
  ][fijas.length];

  return (
    <View style={{ marginTop: 14 }}>
      {/* Bandeja de prendas fijas */}
      <View style={styles.bandeja}>
        <View style={styles.bandejaFila}>
          {Array.from({ length: MAX_FIJAS }).map((_, i) => {
            const f = fijas[i];
            return f ? (
              <Pressable
                key={f.id}
                onPress={() => alternar(f)}
                style={styles.hueco}
                accessibilityRole="button"
                accessibilityLabel={`${nombrePrenda(f)} fija. Toca para soltarla`}
              >
                <View>
                  <MiniPrenda prenda={f} tam={64} radio={16} />
                  <View style={styles.soltar}>
                    <Ionicons name="close" size={12} color="#111" />
                  </View>
                </View>
                <Text style={styles.huecoNombre} numberOfLines={1}>
                  {nombrePrenda(f)}
                </Text>
              </Pressable>
            ) : (
              <View key={`v${i}`} style={styles.hueco} accessible accessibilityLabel={`Lugar ${i + 1} vacío`}>
                <View style={[styles.huecoVacio, i < MIN_FIJAS && { borderColor: "rgba(198,168,255,0.5)" }]}>
                  <Ionicons name="add" size={22} color={i < MIN_FIJAS ? ACENTO : colors.textMuted} />
                </View>
                <Text style={[styles.huecoNombre, { color: colors.textMuted }]}>
                  {i < MIN_FIJAS ? `Prenda ${i + 1}` : "Opcional"}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.bandejaAyuda} accessibilityLiveRegion="polite">
          {ayuda}
        </Text>
        {aviso ? (
          <Text style={styles.bandejaAviso} accessibilityLiveRegion="polite">
            {aviso}
          </Text>
        ) : null}
      </View>

      {/* Resultados */}
      {listo ? (
        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          {resultado.conflicto ? (
            <Mensaje icono="alert-circle-outline" color={colors.warning} texto={resultado.conflicto} />
          ) : outfits.length === 0 ? (
            <Mensaje
              icono="shirt-outline"
              color={colors.textSecondary}
              texto={
                resultado.faltan.length
                  ? `Para cerrar el outfit te falta ${resultado.faltan.join(", ")} en tu armario.`
                  : "No encontré con qué completarlas entre tus prendas activas. Prueba soltando una."
              }
            />
          ) : (
            <>
              <Text style={styles.seccionSinMargen}>
                {outfits.length} combinación{outfits.length === 1 ? "" : "es"} para ti
              </Text>
              {resultado.sinClima ? (
                <Mensaje
                  icono="partly-sunny-outline"
                  color={colors.warning}
                  texto="No van con el clima de hoy: te las armo pensando en un día templado."
                  compacto
                />
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selector}>
                {outfits.map((o, i) => {
                  const activa = i === actual;
                  return (
                    <Pressable
                      key={o.id}
                      onPress={() => {
                        vibrar();
                        setSel({ clave: claveFijas, i });
                      }}
                      style={[styles.chipOpcion, activa && styles.chipOpcionActiva]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: activa }}
                      accessibilityLabel={`Opción ${i + 1}: agrega ${o.lista
                        .filter((p) => !idsFijas.has(p.id))
                        .map((p) => nombrePrenda(p).toLowerCase())
                        .join(", ")}`}
                    >
                      <Text style={[styles.chipOpcionNum, activa && { color: "#111" }]}>{i + 1}</Text>
                      <View style={{ flexDirection: "row", gap: 3 }}>
                        {o.lista
                          .filter((p) => !idsFijas.has(p.id))
                          .slice(0, 4)
                          .map((p) => (
                            <View key={p.id} style={[styles.punto, { backgroundColor: p.colorPrincipal || "#777" }]} />
                          ))}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {elegido ? (
                <TarjetaOutfit
                  outfit={elegido}
                  ajustes={ajustes}
                  alto={290}
                  etiqueta={`Opción ${Math.min(actual, outfits.length - 1) + 1}`}
                  esFavorito={esFavorito(elegido)}
                  onFavorito={onFavorito}
                  fijas={idsFijas}
                />
              ) : null}
              {elegido ? (
                <View style={styles.botones}>
                  <BotonAccion
                    titulo="Lo usaré hoy"
                    icono="checkmark-circle"
                    style={{ flex: 1.3 }}
                    onPress={() => onUsar(elegido)}
                  />
                  <BotonAccion
                    titulo="Ajustar a mano"
                    icono="hand-left-outline"
                    variante="oscuro"
                    style={{ flex: 1 }}
                    onPress={() => onAjustar(elegido)}
                  />
                </View>
              ) : null}
            </>
          )}
        </View>
      ) : (
        <View style={[styles.espera, { marginHorizontal: 16 }]}>
          <Ionicons name="sparkles-outline" size={22} color={ACENTO} />
          <Text style={styles.esperaTexto}>Aquí aparecerán tus combinaciones, con las prendas fijas marcadas con 📌.</Text>
        </View>
      )}

      {/* Armario para elegir */}
      <Text style={[styles.seccion, { paddingHorizontal: 16 }]}>{listo ? "Cambiar prendas" : "Elige de tu armario"}</Text>
      <FilaChips style={{ paddingBottom: 10 }}>
        <Chip compacto texto="Todas" activo={filtro === "TODAS"} onPress={() => setFiltro("TODAS")} />
        {tipos.map((t) => (
          <Chip key={t} compacto texto={TIPOS[t].plural} activo={filtro === t} onPress={() => setFiltro(t)} />
        ))}
      </FilaChips>
      <View style={styles.grilla}>
        {visibles.map((p) => {
          const orden = fijas.findIndex((f) => f.id === p.id);
          const activa = orden >= 0;
          return (
            <Pressable
              key={p.id}
              onPress={() => alternar(p)}
              style={({ pressed }) => [{ width: tam }, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityState={{ selected: activa }}
              accessibilityLabel={`${nombrePrenda(p)}${activa ? ", fija" : ""}`}
            >
              <View style={[styles.celda, activa && styles.celdaActiva]}>
                <MiniPrenda prenda={p} tam={tam - 6} radio={14} />
                {activa ? (
                  <View style={styles.orden}>
                    <Text style={styles.ordenTexto}>{orden + 1}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.celdaNombre, activa && { color: colors.text, fontWeight: "700" }]} numberOfLines={1}>
                {nombrePrenda(p)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Mensaje({ icono, color, texto, compacto }) {
  return (
    <View style={[styles.mensaje, compacto && { marginBottom: 10, paddingVertical: 10 }]} accessibilityLiveRegion="polite">
      <Ionicons name={icono} size={compacto ? 15 : 20} color={color} />
      <Text style={[styles.mensajeTexto, { color }]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cabecera: { paddingTop: 8, paddingBottom: 4 },
  seccion: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginTop: 22,
    marginBottom: 10,
  },
  seccionSinMargen: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 10,
  },

  // Vista previa
  previewCaja: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  preview: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    padding: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#2a2a2a",
  },
  previewManiqui: { flex: 1, alignItems: "center" },
  previewInfo: { flex: 1.15, paddingLeft: 4 },
  manualScroll: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48 },
  previewKicker: {
    color: ACENTO,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  previewTitulo: { color: colors.text, fontSize: 18, fontWeight: "800" },
  previewTexto: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  previewDato: { color: colors.textSecondary, fontSize: 12.5 },
  previewDatoFuerte: { color: colors.text, fontWeight: "700" },
  pildora: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  pildoraTexto: { fontSize: 12, fontWeight: "800" },
  diagFila: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  diagTexto: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 16 },

  // Puestos
  puestos: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#262626",
    overflow: "hidden",
  },
  puestoBorde: { borderBottomWidth: 1, borderBottomColor: colors.border },
  puestoFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 12,
  },
  puestoPrincipal: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 12,
    paddingVertical: 10,
    minHeight: 68,
  },
  puestoVacio: {
    width: 48,
    height: 48,
    borderRadius: 13,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#3a3a3a",
    alignItems: "center",
    justifyContent: "center",
  },
  puestoNombre: { color: colors.text, fontSize: 15, fontWeight: "700" },
  opcional: { color: colors.textMuted, fontSize: 11, fontWeight: "500" },
  puestoValor: { color: colors.textMuted, fontSize: 12.5, marginTop: 2 },
  quitar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.input,
    alignItems: "center",
    justifyContent: "center",
  },
  opciones: {
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 14,
    paddingTop: 2,
  },
  opcion: { width: 80, alignItems: "center" },
  opcionMarco: {
    padding: 2,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: "transparent",
  },
  opcionMarcoActivo: { borderColor: ACENTO },
  check: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ACENTO,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.card,
  },
  opcionNombre: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 4,
    maxWidth: 80,
  },
  combina: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 },
  combinaTexto: { color: ACENTO, fontSize: 10, fontWeight: "700" },
  sinOpciones: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  sinOpcionesTexto: { flex: 1, color: colors.textMuted, fontSize: 13 },

  // Acciones
  botones: { flexDirection: "row", gap: 10, marginTop: 14 },
  nota: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    marginTop: 4,
  },
  linkTexto: { color: colors.textSecondary, fontSize: 14, fontWeight: "600" },
  linkAcento: { color: ACENTO, fontSize: 14, fontWeight: "700" },
  puente: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(198,168,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(198,168,255,0.25)",
  },
  puenteTitulo: { color: colors.text, fontSize: 14, fontWeight: "800" },
  puenteTexto: {
    color: colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },

  // Combíname
  bandeja: {
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#262626",
  },
  bandejaFila: { flexDirection: "row", justifyContent: "space-around" },
  hueco: { width: 80, alignItems: "center", gap: 6 },
  huecoVacio: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#3a3a3a",
    alignItems: "center",
    justifyContent: "center",
  },
  huecoNombre: {
    color: colors.text,
    fontSize: 11.5,
    fontWeight: "600",
    maxWidth: 80,
  },
  soltar: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.card,
  },
  bandejaAyuda: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
    marginTop: 12,
  },
  bandejaAviso: {
    color: ACENTO_2,
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 6,
  },
  espera: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#333",
  },
  esperaTexto: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  selector: { gap: 8, paddingBottom: 12 },
  chipOpcion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "#2c2c2c",
  },
  chipOpcionActiva: { backgroundColor: ACENTO, borderColor: ACENTO },
  chipOpcionNum: { color: colors.text, fontWeight: "800", fontSize: 13 },
  punto: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  mensaje: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.card,
  },
  mensajeTexto: { flex: 1, fontSize: 13, lineHeight: 18 },
  grilla: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 16,
  },
  celda: {
    padding: 1,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "transparent",
  },
  celdaActiva: { borderColor: ACENTO },
  orden: {
    position: "absolute",
    top: 5,
    left: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ACENTO,
    alignItems: "center",
    justifyContent: "center",
  },
  ordenTexto: { color: "#111", fontSize: 12, fontWeight: "800" },
  celdaNombre: { color: colors.textSecondary, fontSize: 11, marginTop: 4 },

  // Vacío
  vacio: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 28,
  },
  vacioIcono: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: "rgba(198,168,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  vacioTitulo: { color: colors.text, fontSize: 20, fontWeight: "800" },
  vacioTexto: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 8,
  },
});
