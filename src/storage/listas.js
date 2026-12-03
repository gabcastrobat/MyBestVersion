// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { crearCola } from "../utils/cola";

// Listas de compras y de cosas que llevar. Van aparte de Tareas: una lista
// se reutiliza (la del mercado, la del gym) y se "reinicia" desmarcando todo.
//
// [{
//   id, nombre, tipo: "compras" | "llevar",
//   items: [{ id, texto, hecho }],
//   recordatorio: ISO | null,   → aviso único (ej: "mañana 7:00 AM")
//   creada, actualizada
// }]

const KEY = "listas";
const enSerie = crearCola();

export const TIPOS_LISTA = {
  compras: { titulo: "Compras", icono: "cart-outline", verbo: "comprar", ejemplo: "pan, leche..." },
  llevar: { titulo: "Para llevar", icono: "bag-handle-outline", verbo: "llevar", ejemplo: "toalla, cargador..." },
};

// Plantillas para arrancar rápido (se pueden editar después)
export const PLANTILLAS = [
  {
    nombre: "Mercado",
    tipo: "compras",
    items: ["Huevos", "Leche", "Pan", "Arroz", "Fruta", "Verduras"],
  },
  {
    nombre: "Gimnasio",
    tipo: "llevar",
    items: ["Toalla", "Botella de agua", "Audífonos", "Candado", "Ropa de cambio"],
  },
  {
    nombre: "Universidad",
    tipo: "llevar",
    items: ["Cargador", "Cuaderno", "Carnet", "Esfero", "Audífonos"],
  },
  {
    nombre: "Viaje",
    tipo: "llevar",
    items: ["Documento", "Cargador", "Cepillo de dientes", "Ropa", "Medicamentos"],
  },
];

export async function getListas() {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : [];
}

async function guardar(listas) {
  await AsyncStorage.setItem(KEY, JSON.stringify(listas));
  return listas;
}

const nuevoId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Aplica `fn` a la lista `id` y guarda. Devuelve todas las listas.
async function cambiarLista(id, fn) {
  const listas = await getListas();
  return guardar(
    listas.map((l) =>
      l.id === id ? { ...fn(l), actualizada: new Date().toISOString() } : l,
    ),
  );
}

/** Crea una lista. `items` = textos iniciales (ej: de una plantilla). */
export const crearLista = enSerie(async ({ nombre, tipo, items = [] }) => {
  const limpio = nombre?.trim();
  if (!limpio) throw new Error("Ponle un nombre a la lista");
  const ahora = new Date().toISOString();
  const nueva = {
    id: nuevoId(),
    nombre: limpio,
    tipo: TIPOS_LISTA[tipo] ? tipo : "compras",
    items: items
      .map((t) => t.trim())
      .filter(Boolean)
      .map((texto) => ({ id: nuevoId(), texto, hecho: false })),
    recordatorio: null,
    creada: ahora,
    actualizada: ahora,
  };
  const listas = await getListas();
  await guardar([nueva, ...listas]);
  return nueva;
});

/** Cambia nombre y/o tipo. */
export const editarLista = enSerie(async (id, { nombre, tipo }) => {
  const limpio = nombre?.trim();
  if (nombre !== undefined && !limpio) throw new Error("Ponle un nombre a la lista");
  return cambiarLista(id, (l) => ({
    ...l,
    ...(limpio && { nombre: limpio }),
    ...(TIPOS_LISTA[tipo] && { tipo }),
  }));
});

export const borrarLista = enSerie(async (id) => {
  const listas = await getListas();
  return guardar(listas.filter((l) => l.id !== id));
});

/** Pone (fecha) o quita (null) el recordatorio de la lista. */
export const fijarRecordatorio = enSerie(async (id, fecha) =>
  cambiarLista(id, (l) => ({
    ...l,
    recordatorio: fecha ? new Date(fecha).toISOString() : null,
  })),
);

/**
 * Agrega uno o varios ítems. Acepta "pan, leche, huevos" (separados por
 * coma o salto de línea) para dictar varios de una.
 */
export const agregarItems = enSerie(async (id, texto) => {
  const nuevos = texto
    .split(/[,\n]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => ({ id: nuevoId(), texto: t, hecho: false }));
  if (!nuevos.length) return getListas();
  return cambiarLista(id, (l) => ({ ...l, items: [...l.items, ...nuevos] }));
});

export const editarItem = enSerie(async (id, itemId, texto) => {
  const limpio = texto.trim();
  if (!limpio) throw new Error("El ítem no puede quedar vacío");
  return cambiarLista(id, (l) => ({
    ...l,
    items: l.items.map((i) => (i.id === itemId ? { ...i, texto: limpio } : i)),
  }));
});

export const marcarItem = enSerie(async (id, itemId) =>
  cambiarLista(id, (l) => ({
    ...l,
    items: l.items.map((i) => (i.id === itemId ? { ...i, hecho: !i.hecho } : i)),
  })),
);

export const borrarItem = enSerie(async (id, itemId) =>
  cambiarLista(id, (l) => ({ ...l, items: l.items.filter((i) => i.id !== itemId) })),
);

/** Desmarca todo: para volver a usar la lista (el mercado de la otra semana). */
export const desmarcarTodo = enSerie(async (id) =>
  cambiarLista(id, (l) => ({
    ...l,
    items: l.items.map((i) => ({ ...i, hecho: false })),
  })),
);

/** Quita los ítems ya marcados. */
export const borrarMarcados = enSerie(async (id) =>
  cambiarLista(id, (l) => ({ ...l, items: l.items.filter((i) => !i.hecho) })),
);
