// Calendarios de afuera (Google Calendar, Outlook...) que se leen por su link
// iCal secreto. SOLO LECTURA y SOLO EN ESTE TELÉFONO: el link da acceso a tu
// calendario, así que no se sube a la nube y se borra al cerrar sesión
// (ver CLAVES_LOCALES_DE_CUENTA y PREFIJOS_LOCALES_DE_CUENTA en sync/almacen.js).
//
//   cal_externos           → [{ id, nombre, color, url, actualizado, error, total }]
//   cal_externo:<id>       → eventos ya leídos (podados), para verlos sin internet

// Directo (sin sincronizar), igual que la vista elegida del calendario
import AsyncStorage from "@react-native-async-storage/async-storage";
import { parsearIcs, podar } from "../calendario/ics";
import { crearCola } from "../utils/cola";
import { hoy, sumarDias } from "../utils/fechas";

export const K_CALENDARIOS = "cal_externos";
export const PREFIJO_CACHE = "cal_externo:";

// Colores para elegir (ninguno es el de tareas, hábitos o Mi día, ni rojo)
export const COLORES_EXTERNOS = ["#4F8EF7", "#33B679", "#22B8CF", "#F6BF26", "#9B8CFF", "#FF9E7A"];

// Se vuelve a descargar al abrir el calendario si pasó más que esto
export const REFRESCAR_CADA_MS = 15 * 60 * 1000;
// Lo que ya pasó hace más de esto no se guarda
const DIAS_ATRAS = 120;
// Por encima de esto Android puede no guardar el texto en una sola clave
const MAX_CACHE = 1_500_000;
const TIEMPO_MAX_MS = 20_000;

const enSerie = crearCola();

export async function getCalendariosExternos() {
  try {
    const crudo = await AsyncStorage.getItem(K_CALENDARIOS);
    const lista = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(lista) ? lista.filter((c) => c && c.id && c.url) : [];
  } catch {
    return [];
  }
}

async function guardarLista(lista) {
  await AsyncStorage.setItem(K_CALENDARIOS, JSON.stringify(lista));
}

/** Eventos guardados de un calendario (lista vacía si no hay o se dañó). */
export async function getEventosExternos(id) {
  try {
    const crudo = await AsyncStorage.getItem(PREFIJO_CACHE + id);
    const eventos = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(eventos) ? eventos : [];
  } catch {
    return [];
  }
}

/**
 * Limpia lo que pega la persona: quita espacios, pasa webcal:// a https://.
 * Devuelve null si no parece un link.
 */
export function normalizarUrl(texto) {
  const t = String(texto ?? "").trim().replace(/^webcals?:\/\//i, "https://");
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+\/\S*$/i.test(t)) return null;
  return t;
}

// Descarga y lee el .ics. Lanza un Error con un mensaje para la persona.
async function descargar(url) {
  const control = typeof AbortController !== "undefined" ? new AbortController() : null;
  const reloj = control ? setTimeout(() => control.abort(), TIEMPO_MAX_MS) : null;
  let texto;
  try {
    const res = await fetch(url, { signal: control?.signal, headers: { Accept: "text/calendar, */*" } });
    if (res.status === 404 || res.status === 403 || res.status === 401) {
      throw new Error("El link ya no sirve (¿lo restableciste en Google?). Copia el nuevo.");
    }
    if (!res.ok) throw new Error(`El servidor respondió ${res.status}. Intenta más tarde.`);
    texto = await res.text();
  } catch (e) {
    if (e?.name === "AbortError") throw new Error("Tardó demasiado. Revisa tu internet.");
    if (e instanceof Error && e.message && !/network|fetch|failed/i.test(e.message)) throw e;
    throw new Error("No se pudo descargar. Revisa tu internet y el link.");
  } finally {
    if (reloj) clearTimeout(reloj);
  }
  if (!texto.includes("BEGIN:VCALENDAR")) {
    throw new Error(
      "Ese link no es un calendario. En Google usa la «Dirección secreta en formato iCal» (termina en .ics).",
    );
  }
  return parsearIcs(texto);
}

async function guardarEventos(id, eventos) {
  let vigentes = podar(eventos, sumarDias(hoy(), -DIAS_ATRAS));
  let json = JSON.stringify(vigentes);
  if (json.length > MAX_CACHE) {
    // Muy grande: solo de hoy en adelante
    vigentes = podar(eventos, hoy());
    json = JSON.stringify(vigentes);
    if (json.length > MAX_CACHE) throw new Error("Ese calendario es demasiado grande para guardarlo en el teléfono.");
  }
  await AsyncStorage.setItem(PREFIJO_CACHE + id, json);
  return vigentes.length;
}

/**
 * Agrega un calendario: lo descarga primero, así un link malo no se guarda.
 * @returns el calendario guardado
 */
export const agregarCalendarioExterno = enSerie(async ({ url, nombre, color }) => {
  const limpia = normalizarUrl(url);
  if (!limpia) throw new Error("Pega el link completo (empieza con https://).");
  const lista = await getCalendariosExternos();
  if (lista.some((c) => c.url === limpia)) throw new Error("Ese calendario ya está agregado.");
  const { nombre: nombreIcs, eventos } = await descargar(limpia);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const total = await guardarEventos(id, eventos);
  const cal = {
    id,
    nombre: (nombre ?? "").trim() || nombreIcs || "Google Calendar",
    color: color || COLORES_EXTERNOS[lista.length % COLORES_EXTERNOS.length],
    url: limpia,
    actualizado: Date.now(),
    error: null,
    total,
  };
  await guardarLista([...lista, cal]);
  return cal;
});

export const editarCalendarioExterno = enSerie(async (id, cambios) => {
  const lista = await getCalendariosExternos();
  await guardarLista(
    lista.map((c) =>
      c.id === id
        ? {
            ...c,
            ...(cambios.nombre?.trim() ? { nombre: cambios.nombre.trim() } : {}),
            ...(cambios.color ? { color: cambios.color } : {}),
          }
        : c,
    ),
  );
});

export const quitarCalendarioExterno = enSerie(async (id) => {
  const lista = await getCalendariosExternos();
  await guardarLista(lista.filter((c) => c.id !== id));
  await AsyncStorage.removeItem(PREFIJO_CACHE + id);
});

/**
 * Vuelve a descargar los calendarios. Sin `forzar`, solo los que llevan más
 * de REFRESCAR_CADA_MS sin actualizarse. Si uno falla se quedan sus eventos
 * de antes y se guarda el error para mostrarlo.
 * @returns {Promise<boolean>} true si algo cambió
 */
export const refrescarCalendariosExternos = enSerie(async ({ forzar = false } = {}) => {
  const lista = await getCalendariosExternos();
  const ahora = Date.now();
  const toca = lista.filter((c) => forzar || !c.actualizado || ahora - c.actualizado > REFRESCAR_CADA_MS);
  if (!toca.length) return false;
  const resultados = new Map();
  await Promise.all(
    toca.map(async (c) => {
      try {
        const { eventos } = await descargar(c.url);
        const total = await guardarEventos(c.id, eventos);
        resultados.set(c.id, { actualizado: Date.now(), error: null, total });
      } catch (e) {
        // Se marca la hora para no reintentar en cada foco; con "Actualizar" se fuerza
        resultados.set(c.id, { actualizado: Date.now(), error: e.message || "No se pudo actualizar" });
      }
    }),
  );
  // Se relee por si mientras tanto quitaron uno
  const actual = await getCalendariosExternos();
  await guardarLista(actual.map((c) => (resultados.has(c.id) ? { ...c, ...resultados.get(c.id) } : c)));
  return true;
});
