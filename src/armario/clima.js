import AsyncStorage from "@react-native-async-storage/async-storage";

// Clima del día con Open-Meteo (sin API key). Se guarda en caché 3 horas
// para no pedirlo cada vez que se abre la pantalla. Sin red → último valor
// guardado o un día "templado" con aviso.
// Atribución: "Datos del clima: Open-Meteo.com (CC BY 4.0)".

export { analizarClima } from "./analisisClima.js";

const CACHE_KEY = "armario_clima_cache";
const TRES_HORAS = 3 * 60 * 60 * 1000;

export const CLIMA_TEMPLADO = {
  tempActual: 16,
  tempAparenteMax: 18,
  tempAparenteMin: 11,
  probLluvia: 20,
  uvMax: 5,
  vientoMax: 10,
  codigo: 2,
  esDia: true,
  supuesto: true,
};

export async function buscarCiudades(texto) {
  const q = texto.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    q,
  )}&count=6&language=es&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding ${res.status}`);
  const json = await res.json();
  return (json.results || []).map((r) => ({
    nombre: r.name,
    region: [r.admin1, r.country].filter(Boolean).join(", "),
    // 2 decimales ≈ 1,1 km: suficiente para el clima, más privado
    lat: Math.round(r.latitude * 100) / 100,
    lon: Math.round(r.longitude * 100) / 100,
  }));
}

export async function obtenerClima(ciudad, { forzar = false } = {}) {
  if (!ciudad) return { ...CLIMA_TEMPLADO };
  const clave = `${ciudad.lat},${ciudad.lon}`;
  let cache = null;
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    cache = raw ? JSON.parse(raw) : null;
  } catch {
    cache = null;
  }
  const hoy = new Date().toDateString();
  if (
    !forzar &&
    cache &&
    cache.clave === clave &&
    cache.dia === hoy &&
    Date.now() - cache.hora < TRES_HORAS
  ) {
    return cache.clima;
  }
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${ciudad.lat}&longitude=${ciudad.lon}` +
      "&current=temperature_2m,apparent_temperature,weather_code,is_day" +
      "&daily=apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,uv_index_max,weather_code,wind_speed_10m_max" +
      "&timezone=auto&forecast_days=1";
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Clima ${res.status}`);
    const j = await res.json();
    const d = j.daily || {};
    const clima = {
      tempActual: j.current?.temperature_2m ?? d.apparent_temperature_max?.[0],
      tempAparenteMax: d.apparent_temperature_max?.[0] ?? 18,
      tempAparenteMin: d.apparent_temperature_min?.[0] ?? 11,
      probLluvia: d.precipitation_probability_max?.[0] ?? 0,
      uvMax: d.uv_index_max?.[0] ?? 0,
      vientoMax: d.wind_speed_10m_max?.[0] ?? 0,
      codigo: d.weather_code?.[0] ?? j.current?.weather_code ?? 0,
      esDia: j.current?.is_day !== 0,
      supuesto: false,
    };
    await AsyncStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ clave, dia: hoy, hora: Date.now(), clima }),
    );
    return clima;
  } catch {
    if (cache && cache.clave === clave) return { ...cache.clima, viejo: true };
    return { ...CLIMA_TEMPLADO, sinRed: true };
  }
}

// Códigos WMO → descripción e icono (Ionicons)
export function describirCodigo(codigo, esDia = true) {
  if (codigo === 0) return { texto: "Despejado", icono: esDia ? "sunny" : "moon" };
  if (codigo <= 2) return { texto: "Parcialmente nublado", icono: esDia ? "partly-sunny" : "cloudy-night" };
  if (codigo === 3) return { texto: "Nublado", icono: "cloudy" };
  if (codigo <= 48) return { texto: "Niebla", icono: "cloudy" };
  if (codigo <= 57) return { texto: "Llovizna", icono: "rainy" };
  if (codigo <= 67) return { texto: "Lluvia", icono: "rainy" };
  if (codigo <= 77) return { texto: "Nieve", icono: "snow" };
  if (codigo <= 82) return { texto: "Aguaceros", icono: "rainy" };
  if (codigo <= 86) return { texto: "Nevadas", icono: "snow" };
  return { texto: "Tormenta", icono: "thunderstorm" };
}

const NOMBRE_TEMPORADA = {
  INVIERNO: "look invernal",
  OTONO: "look otoñal",
  PRIMAVERA: "look primaveral",
  VERANO: "look de verano",
};

export function fraseDelDia(clima, analisis) {
  const t = Math.round(analisis.tDia);
  const partes = [`Hoy es día de ${NOMBRE_TEMPORADA[analisis.temporada]}: ~${t} °C`];
  if (clima.probLluvia >= 30) partes.push(`${Math.round(clima.probLluvia)} % de lluvia`);
  let frase = partes.join(" y ");
  if (analisis.porCapas) frase += ". Ve por capas: el día cambia mucho";
  return frase + ".";
}
