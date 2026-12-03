// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { crearCola } from "../utils/cola";
import { hoy, sumarDias } from "../utils/fechas";

// "Mi día": el plan del día con cosas cortas (desayunar, tender la cama...).
// Va aparte de Tareas y de Hábitos: no da XP ni lleva racha, es solo el
// guion del día para no olvidar nada.
//
// Todo vive en una clave:
// {
//   rutina:  [{ id, nombre, icono, hora, avisar }]  → se repite todos los días
//   extras:  { "2026-12-03": [{ ... }] }            → solo ese día
//   (hora = lugar en el plan; avisar = además manda notificación a esa hora)
//   hechos:  { "2026-12-03": ["id1", "id2"] }       → qué se marcó cada día
// }
// Igual que los hábitos, marcar escribe en `hechos[fecha]`: no hay estado
// que reiniciar a medianoche, el día nuevo simplemente arranca vacío.

const KEY = "mi_dia";
// Días de `hechos` y `extras` que se guardan hacia atrás (para no crecer sin fin)
const DIAS_GUARDADOS = 30;

const enSerie = crearCola();

const VACIO = { rutina: [], extras: {}, hechos: {} };

export async function getMiDia() {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return VACIO;
  const d = JSON.parse(raw);
  return {
    rutina: d.rutina ?? [],
    extras: d.extras ?? {},
    hechos: d.hechos ?? {},
  };
}

// Quita días viejos de `hechos` y `extras` antes de guardar
function podar(datos) {
  const limite = sumarDias(hoy(), -DIAS_GUARDADOS);
  const filtrar = (obj) =>
    Object.fromEntries(Object.entries(obj).filter(([f]) => f >= limite));
  return { ...datos, extras: filtrar(datos.extras), hechos: filtrar(datos.hechos) };
}

async function guardar(datos) {
  const limpios = podar(datos);
  await AsyncStorage.setItem(KEY, JSON.stringify(limpios));
  return limpios;
}

const nuevoId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function limpiarItem(item) {
  const nombre = item.nombre?.trim();
  if (!nombre) throw new Error("Escribe qué vas a hacer");
  return {
    nombre,
    icono: item.icono || "ellipse-outline",
    hora: item.hora || null, // "7:30 AM" o null
    // Sin hora no hay a qué hora avisar
    avisar: !!item.hora && item.avisar !== false,
  };
}

/**
 * Los ítems de un día: la rutina diaria + lo agregado solo para ese día,
 * cada uno con `diario` (viene de la rutina) y `hecho`.
 */
export function itemsDelDia(datos, fecha) {
  const hechos = new Set(datos.hechos[fecha] ?? []);
  return [
    ...datos.rutina.map((i) => ({ ...i, diario: true, hecho: hechos.has(i.id) })),
    ...(datos.extras[fecha] ?? []).map((i) => ({
      ...i,
      diario: false,
      hecho: hechos.has(i.id),
    })),
  ];
}

/**
 * Agrega un ítem. `diario: true` → a la rutina de todos los días;
 * si no, solo a `fecha`.
 */
export const agregarItem = enSerie(async (item, { diario, fecha }) => {
  const datos = await getMiDia();
  const nuevo = { id: nuevoId(), ...limpiarItem(item) };
  if (diario) {
    return guardar({ ...datos, rutina: [...datos.rutina, nuevo] });
  }
  const delDia = datos.extras[fecha] ?? [];
  return guardar({
    ...datos,
    extras: { ...datos.extras, [fecha]: [...delDia, nuevo] },
  });
});

/** Varios ítems de una vez a la rutina diaria (ej: la rutina sugerida). */
export const agregarVariosARutina = enSerie(async (items) => {
  const datos = await getMiDia();
  const existentes = new Set(datos.rutina.map((i) => i.nombre.toLowerCase()));
  const nuevos = items
    .filter((i) => !existentes.has(i.nombre.toLowerCase()))
    .map((i) => ({ id: nuevoId(), ...limpiarItem(i) }));
  return guardar({ ...datos, rutina: [...datos.rutina, ...nuevos] });
});

/**
 * Edita un ítem (nombre, icono, hora) y, si cambió `diario`, lo pasa de la
 * rutina a "solo `fecha`" o al revés, conservando su id (y si estaba hecho).
 */
export const editarItem = enSerie(async (id, cambios, { diario, fecha }) => {
  const datos = await getMiDia();
  const enRutina = datos.rutina.find((i) => i.id === id);
  const fechaExtra = enRutina
    ? null
    : Object.keys(datos.extras).find((f) => datos.extras[f].some((i) => i.id === id));
  const actual =
    enRutina ?? datos.extras[fechaExtra]?.find((i) => i.id === id);
  if (!actual) return datos;

  const editado = { id, ...limpiarItem({ ...actual, ...cambios }) };
  let rutina = datos.rutina.filter((i) => i.id !== id);
  const extras = { ...datos.extras };
  if (fechaExtra) extras[fechaExtra] = extras[fechaExtra].filter((i) => i.id !== id);

  if (diario) {
    // Conserva su lugar en la rutina si ya estaba ahí
    rutina = enRutina
      ? datos.rutina.map((i) => (i.id === id ? editado : i))
      : [...rutina, editado];
  } else {
    const destino = fechaExtra ?? fecha;
    extras[destino] = [...(extras[destino] ?? []), editado];
  }
  return guardar({ ...datos, rutina, extras });
});

/** Borra el ítem (de la rutina o del día donde estaba). */
export const borrarItem = enSerie(async (id) => {
  const datos = await getMiDia();
  const extras = Object.fromEntries(
    Object.entries(datos.extras).map(([f, items]) => [
      f,
      items.filter((i) => i.id !== id),
    ]),
  );
  return guardar({
    ...datos,
    rutina: datos.rutina.filter((i) => i.id !== id),
    extras,
  });
});

/** Marca o desmarca un ítem en `fecha`. */
export const marcarItem = enSerie(async (id, fecha) => {
  const datos = await getMiDia();
  const lista = datos.hechos[fecha] ?? [];
  const nueva = lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
  return guardar({ ...datos, hechos: { ...datos.hechos, [fecha]: nueva } });
});
