// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { crearCola } from "../utils/cola";
import { fechaLocal, hoy } from "../utils/fechas";
import { premiar, quitarPremio } from "./personaje";

// Todas las escrituras pasan por la misma cola (ver utils/cola.js)
const enSerie = crearCola();

const KEY = "bitacoras";

// Forma de una entrada:
// {
//   id, fecha: "YYYY-MM-DD" (día al que pertenece, puede ser un día pasado),
//   titulo, texto, animo: clave de ANIMOS | null, etiquetas: [clave],
//   creadaEn, actualizadaEn: ISO
// }

// Más recientes primero: por día y, dentro del mismo día, por hora de creación
function ordenar(lista) {
  return [...lista].sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) || b.creadaEn.localeCompare(a.creadaEn),
  );
}

// Solo se guardan los campos conocidos y ya limpios
function limpiar(datos) {
  const titulo = (datos.titulo ?? "").trim();
  const texto = (datos.texto ?? "").trim();
  if (!titulo && !texto) {
    throw new Error("Escribe algo antes de guardar");
  }
  return {
    titulo,
    texto,
    fecha: datos.fecha || hoy(),
    animo: datos.animo ?? null,
    etiquetas: Array.isArray(datos.etiquetas) ? datos.etiquetas : [],
  };
}

export async function getBitacoras() {
  const data = await AsyncStorage.getItem(KEY);
  return data ? ordenar(JSON.parse(data)) : [];
}

export const saveBitacora = enSerie(async (datos) => {
  const lista = await getBitacoras();
  const ahora = new Date().toISOString();
  const nueva = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...limpiar(datos),
    creadaEn: ahora,
    actualizadaEn: ahora,
  };
  const actualizadas = ordenar([...lista, nueva]);
  await AsyncStorage.setItem(KEY, JSON.stringify(actualizadas));

  // Juego: escribir en la bitácora da XP una vez al día (TOPE_DIARIO)
  await premiar(clavePremio(nueva), {
    tipo: "bitacora",
    texto: "Escribiste en tu bitácora",
    contador: "bitacoras",
  });
  return actualizadas;
});

// La fecha de la clave es el día en que se ESCRIBIÓ (no el día al que
// pertenece la entrada): así no se cobra varias veces escribiendo días viejos.
function clavePremio(entrada) {
  return `bitacora:${entrada.id}:${fechaLocal(new Date(entrada.creadaEn))}`;
}

export const updateBitacora = enSerie(async (id, datos) => {
  const lista = await getBitacoras();
  const cambios = limpiar(datos);
  const actualizadas = ordenar(
    lista.map((b) =>
      b.id === id
        ? { ...b, ...cambios, actualizadaEn: new Date().toISOString() }
        : b,
    ),
  );
  await AsyncStorage.setItem(KEY, JSON.stringify(actualizadas));
  return actualizadas;
});

export const deleteBitacora = enSerie(async (id) => {
  const lista = await getBitacoras();
  const borrada = lista.find((b) => b.id === id);
  const filtradas = lista.filter((b) => b.id !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(filtradas));
  // Si esa entrada fue la que dio el premio del día, se devuelve
  if (borrada) await quitarPremio(clavePremio(borrada), "Entrada de bitácora");
  return filtradas;
});
