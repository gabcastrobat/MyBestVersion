// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { crearCola } from "../utils/cola";

// Notas e ideas: van APARTE de las bitácoras. La bitácora es el diario (un
// día, un ánimo); una nota es algo suelto que quieres guardar o retomar: una
// idea de negocio, un dato, un link, algo que se te ocurrió en la ducha.
//
// [{
//   id, tipo: "nota" | "idea",
//   titulo, texto,
//   fijada: bool,          → arriba de todo
//   creadaEn, actualizadaEn: ISO
// }]

const KEY = "notas";
const enSerie = crearCola();

export const TIPOS_NOTA = {
  nota: { nombre: "Nota", plural: "Notas", icono: "document-text-outline" },
  idea: { nombre: "Idea", plural: "Ideas", icono: "bulb-outline" },
};

// Fijadas primero; dentro de cada grupo, lo último que tocaste arriba
function ordenar(lista) {
  return [...lista].sort(
    (a, b) =>
      Number(!!b.fijada) - Number(!!a.fijada) ||
      b.actualizadaEn.localeCompare(a.actualizadaEn),
  );
}

function limpiar(datos) {
  const titulo = (datos.titulo ?? "").trim();
  const texto = (datos.texto ?? "").trim();
  if (!titulo && !texto) throw new Error("Escribe algo antes de guardar");
  return {
    titulo,
    texto,
    tipo: TIPOS_NOTA[datos.tipo] ? datos.tipo : "nota",
    fijada: !!datos.fijada,
  };
}

const nuevoId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export async function getNotas() {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? ordenar(JSON.parse(raw)) : [];
}

async function guardar(lista) {
  const ordenadas = ordenar(lista);
  await AsyncStorage.setItem(KEY, JSON.stringify(ordenadas));
  return ordenadas;
}

export const crearNota = enSerie(async (datos) => {
  const lista = await getNotas();
  const ahora = new Date().toISOString();
  return guardar([
    ...lista,
    { id: nuevoId(), ...limpiar(datos), creadaEn: ahora, actualizadaEn: ahora },
  ]);
});

export const editarNota = enSerie(async (id, datos) => {
  const lista = await getNotas();
  const cambios = limpiar(datos);
  const ahora = new Date().toISOString();
  return guardar(
    lista.map((n) => (n.id === id ? { ...n, ...cambios, actualizadaEn: ahora } : n)),
  );
});

// Fijar no cuenta como "editar": no cambia la fecha ni el orden dentro del grupo
export const alternarFijada = enSerie(async (id) => {
  const lista = await getNotas();
  return guardar(lista.map((n) => (n.id === id ? { ...n, fijada: !n.fijada } : n)));
});

export const borrarNota = enSerie(async (id) => {
  const lista = await getNotas();
  return guardar(lista.filter((n) => n.id !== id));
});
