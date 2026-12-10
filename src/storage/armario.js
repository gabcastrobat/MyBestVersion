// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { esNeutro } from "../armario/color";
import { claveOutfit } from "../armario/motor";
import { crearCola } from "../utils/cola";
import { fechaLocal } from "../utils/fechas";
import { borrarFoto } from "../armario/imagenes";

// Armario: prendas, favoritos, historial de uso, valoraciones y ajustes.
// Las fotos NO van aquí (solo su ruta): viven en el almacenamiento privado.
const enSerie = crearCola();

const K_PRENDAS = "armario_prendas";
const K_FAVORITOS = "armario_favoritos";
const K_HISTORIAL = "armario_historial";
const K_VALORACIONES = "armario_valoraciones";
const K_AJUSTES = "armario_ajustes";

export const AJUSTES_INICIALES = {
  configurado: false,
  silueta: "MASCULINA", // MASCULINA | MASCULINA (las prendas no tienen género)
  colorManiqui: "GRIS", // GRIS | BEIGE
  ciudad: null, // { nombre, region, lat, lon }
  paletaId: null,
  ejesColorimetria: null,
  diasSinRepetirOutfit: 7,
  diasSinRepetirPrenda: 2,
  modoBajoneado: null, // null = aún no se preguntó · ACOMPANAR | LEVANTAR
  ajusteAbrigo: 0, // aprende de "pasé frío / pasé calor"
};

async function leer(key, inicial) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : inicial;
  } catch {
    return inicial;
  }
}

const escribir = (key, valor) => AsyncStorage.setItem(key, JSON.stringify(valor));

export const getPrendas = () => leer(K_PRENDAS, []);
export const getFavoritos = () => leer(K_FAVORITOS, []);
export const getHistorial = () => leer(K_HISTORIAL, []);
export const getValoraciones = () => leer(K_VALORACIONES, []);
export async function getAjustes() {
  return { ...AJUSTES_INICIALES, ...(await leer(K_AJUSTES, {})) };
}

function nuevoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizar(prenda) {
  const colorPrincipal = prenda.colorPrincipal || prenda.colores?.[0]?.hex || "#808080";
  return {
    estado: "ACTIVA",
    patron: "LISO",
    temporadas: [],
    ocasiones: [],
    vecesUsada: 0,
    ultimaVezUsada: null,
    ...prenda,
    colorPrincipal,
    esNeutro: esNeutro(colorPrincipal),
  };
}

export const guardarPrenda = enSerie(async (prenda) => {
  const prendas = await getPrendas();
  if (prenda.id && prendas.some((p) => p.id === prenda.id)) {
    const nuevas = prendas.map((p) => (p.id === prenda.id ? normalizar({ ...p, ...prenda }) : p));
    await escribir(K_PRENDAS, nuevas);
    return nuevas;
  }
  const nueva = normalizar({ ...prenda, id: prenda.id || nuevoId(), fechaAlta: new Date().toISOString() });
  const nuevas = [nueva, ...prendas];
  await escribir(K_PRENDAS, nuevas);
  return nuevas;
});

export const guardarPrendas = enSerie(async (lista) => {
  const prendas = await getPrendas();
  const ahora = new Date().toISOString();
  const nuevas = [
    ...lista.map((p) => normalizar({ ...p, id: p.id || nuevoId(), fechaAlta: p.fechaAlta || ahora })),
    ...prendas,
  ];
  await escribir(K_PRENDAS, nuevas);
  return nuevas;
});

export const eliminarPrenda = enSerie(async (id) => {
  const prendas = await getPrendas();
  const prenda = prendas.find((p) => p.id === id);
  if (prenda?.foto) borrarFoto(prenda.foto);
  const nuevas = prendas.filter((p) => p.id !== id);
  await escribir(K_PRENDAS, nuevas);
  return nuevas;
});

export const eliminarEjemplos = enSerie(async () => {
  const prendas = await getPrendas();
  const nuevas = prendas.filter((p) => !p.ejemplo);
  await escribir(K_PRENDAS, nuevas);
  return nuevas;
});

export const alternarFavorito = enSerie(async (outfit) => {
  const favs = await getFavoritos();
  const clave = outfit.id || claveOutfit(outfit.lista);
  const existe = favs.some((f) => f.clave === clave);
  const nuevos = existe
    ? favs.filter((f) => f.clave !== clave)
    : [{ clave, prendaIds: outfit.lista.map((p) => p.id), fecha: new Date().toISOString() }, ...favs];
  await escribir(K_FAVORITOS, nuevos);
  return nuevos;
});

/**
 * "Lo usaré hoy": guarda el uso y actualiza ultimaVezUsada/vecesUsada de
 * cada prenda (desnormalizado para que la rotación sea rápida).
 */
export const registrarUso = enSerie(async (outfit, contexto = {}) => {
  const historial = await getHistorial();
  const fecha = new Date().toISOString();
  const hoy = fechaLocal();
  const clave = outfit.id || claveOutfit(outfit.lista);
  // Un solo outfit por día: si ya había uno hoy, se reemplaza
  const sinHoy = historial.filter((h) => h.dia !== hoy);
  const previo = historial.find((h) => h.dia === hoy);
  const entrada = {
    id: nuevoId(),
    clave,
    fecha,
    dia: hoy,
    prendaIds: outfit.lista.map((p) => p.id),
    tempMin: contexto.clima?.tempAparenteMin ?? null,
    tempMax: contexto.clima?.tempAparenteMax ?? null,
    probLluvia: contexto.clima?.probLluvia ?? null,
    animo: contexto.animo || null,
    ocasion: contexto.ocasion || null,
    fueRecomendado: !!contexto.fueRecomendado,
  };
  const nuevoHistorial = [entrada, ...sinHoy].slice(0, 400);
  await escribir(K_HISTORIAL, nuevoHistorial);

  const prendas = await getPrendas();
  const usadas = new Set(entrada.prendaIds);
  const deshacer = new Set(previo ? previo.prendaIds : []);
  const nuevas = prendas.map((p) => {
    let veces = p.vecesUsada || 0;
    if (deshacer.has(p.id)) veces = Math.max(0, veces - 1);
    if (usadas.has(p.id)) return { ...p, vecesUsada: veces + 1, ultimaVezUsada: fecha };
    return deshacer.has(p.id) ? { ...p, vecesUsada: veces } : p;
  });
  await escribir(K_PRENDAS, nuevas);
  return { historial: nuevoHistorial, prendas: nuevas, entrada };
});

export const guardarValoracion = enSerie(async (valoracion) => {
  const lista = await getValoraciones();
  const nueva = { id: nuevoId(), fecha: new Date().toISOString(), ...valoracion };
  const nuevas = [nueva, ...lista].slice(0, 300);
  await escribir(K_VALORACIONES, nuevas);

  // Aprende de la sensación térmica: ajusta el abrigo requerido de a poco
  const etiquetas = valoracion.etiquetas || [];
  if (etiquetas.includes("PASE_FRIO") || etiquetas.includes("PASE_CALOR")) {
    const ajustes = await getAjustes();
    const delta = etiquetas.includes("PASE_FRIO") ? 0.5 : -0.5;
    const ajusteAbrigo = Math.max(-1.5, Math.min(1.5, (ajustes.ajusteAbrigo || 0) + delta));
    await escribir(K_AJUSTES, { ...ajustes, ajusteAbrigo });
  }
  return nuevas;
});

export const guardarAjustes = enSerie(async (cambios) => {
  const ajustes = await getAjustes();
  const nuevos = { ...ajustes, ...cambios };
  await escribir(K_AJUSTES, nuevos);
  return nuevos;
});

export const borrarTodo = enSerie(async () => {
  const prendas = await getPrendas();
  prendas.forEach((p) => p.foto && borrarFoto(p.foto));
  await AsyncStorage.multiRemove([K_PRENDAS, K_FAVORITOS, K_HISTORIAL, K_VALORACIONES, K_AJUSTES]);
});
