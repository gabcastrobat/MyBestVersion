// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import { fechaLocal, hoy } from "../utils/fechas";
import { crearCola } from "../utils/cola";

// Todas las escrituras de este archivo pasan por la misma cola: así dos
// cambios casi simultáneos no se pisan (ver utils/cola.js).
const enSerie = crearCola();

// Historial de actividades: el "diario" de todo lo que completas.
//
// Rutinas y tareas se reinician cada día, pero este historial NO se borra.
// Es la fuente que después leerán el Calendario y las estadísticas.
//
// Cada actividad se ve así:
// {
//   id: "1762440000000-k3j9x2",   // único, aunque se creen dos en el mismo ms
//   tipo: "rutina" | "tarea",      // más adelante: "entreno", "alarma"...
//   refId: "1762...",              // id de la rutina/tarea original
//   nombre: "Correr 5km",          // copia del nombre: la tarea puede borrarse después
//   categoria: "Ejercicio" | null,
//   fecha: "2026-11-06",           // día local, para agrupar en el calendario
//   completadaEn: "2026-11-06T...",// momento exacto (ISO)
//   updatedAt: "2026-11-06T...",   // última modificación
// }

// El historial se parte por año ("actividades_2026", "actividades_2027"...):
// así ninguna clave crece sin límite y cada sincronización sube solo el año
// que cambió. La clave vieja "actividades" (todo junto) se migra sola.
const KEY_VIEJA = "actividades";
const PREFIJO = "actividades_";
const claveDelAnio = (fecha) => `${PREFIJO}${fecha.slice(0, 4)}`;
const esClaveDeAnio = (k) => /^actividades_\d{4}$/.test(k);

// Id único sin librerías: tiempo actual + 6 caracteres aleatorios
function nuevoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function leerClave(clave) {
  const data = await AsyncStorage.getItem(clave);
  return data ? JSON.parse(data) : [];
}

// Pasa lo que haya en la clave vieja a las claves por año (sin duplicar por
// id) y borra la vieja. Si otro celular con la versión anterior vuelve a
// escribirla, la próxima lectura la vuelve a repartir.
let migrando = null;
function migrarClaveVieja() {
  if (!migrando) {
    migrando = (async () => {
      const viejas = await leerClave(KEY_VIEJA);
      if (viejas.length === 0) {
        if ((await AsyncStorage.getItem(KEY_VIEJA)) !== null)
          await AsyncStorage.removeItem(KEY_VIEJA);
        return;
      }
      await AsyncStorage.setItem("actividades_backup_v1", JSON.stringify(viejas));
      const porAnio = {};
      for (const a of viejas) {
        if (a.deleted || !a.fecha) continue;
        (porAnio[claveDelAnio(a.fecha)] ??= []).push(a);
      }
      for (const [clave, nuevas] of Object.entries(porAnio)) {
        const actuales = await leerClave(clave);
        const ids = new Set(actuales.map((a) => a.id));
        await AsyncStorage.setItem(
          clave,
          JSON.stringify([...actuales, ...nuevas.filter((a) => !ids.has(a.id))]),
        );
      }
      await AsyncStorage.removeItem(KEY_VIEJA);
    })().finally(() => {
      migrando = null;
    });
  }
  return migrando;
}

// Lee TODOS los años
async function leerTodas() {
  await migrarClaveVieja();
  const claves = (await AsyncStorage.getAllKeys()).filter(esClaveDeAnio).sort();
  const pares = await AsyncStorage.multiGet(claves);
  return pares.flatMap(([, raw]) => (raw ? JSON.parse(raw) : []));
}

// Actividades visibles (las versiones viejas marcaban borradas con `deleted`)
export async function getActividades() {
  const todas = await leerTodas();
  return todas.filter((a) => !a.deleted);
}

// Actividades de un día concreto. fecha = "YYYY-MM-DD" (solo lee ese año)
export async function getActividadesPorFecha(fecha) {
  await migrarClaveVieja();
  const delAnio = await leerClave(claveDelAnio(fecha));
  return delAnio.filter((a) => !a.deleted && a.fecha === fecha);
}

// Resumen para pintar el calendario: cuántas cosas de cada tipo hubo por día.
// Devuelve un objeto (como un HashMap<String, ...> en Java):
// { "2026-11-06": { rutina: 2, tarea: 1 }, "2026-11-05": { rutina: 1 } }
export async function getResumenPorFecha() {
  const actividades = await getActividades();
  const resumen = {};
  for (const a of actividades) {
    if (!resumen[a.fecha]) resumen[a.fecha] = {};
    resumen[a.fecha][a.tipo] = (resumen[a.fecha][a.tipo] || 0) + 1;
  }
  return resumen;
}

// Últimas actividades de un tipo ("rutina", "tarea"...), más recientes primero
export async function getHistorial(tipo, limite = 50) {
  const actividades = await getActividades();
  return actividades
    .filter((a) => a.tipo === tipo)
    .sort((a, b) => b.completadaEn.localeCompare(a.completadaEn))
    .slice(0, limite);
}

// Registra que se completó algo. `item` es la rutina o tarea completada.
export const registrarActividad = enSerie(async (tipo, item) => {
  await migrarClaveVieja();
  const ahora = new Date();
  const fecha = fechaLocal(ahora);
  const clave = claveDelAnio(fecha);
  const todas = await leerClave(clave);

  // Evita duplicados: si ya hay registro activo de este item hoy, no repetir
  const yaExiste = todas.some(
    (a) =>
      !a.deleted && a.tipo === tipo && a.refId === item.id && a.fecha === fecha,
  );
  if (yaExiste) return;

  todas.push({
    id: nuevoId(),
    tipo,
    refId: item.id,
    nombre: item.nombre,
    categoria: item.categoria ?? null,
    fecha,
    completadaEn: ahora.toISOString(),
    updatedAt: ahora.toISOString(),
  });
  await AsyncStorage.setItem(clave, JSON.stringify(todas));
});

// Deshace el registro de HOY (cuando desmarcas algo por error).
// Los días anteriores no se tocan: el historial es historial.
// Cada clave viaja entera, así que no hace falta dejar "borradas lógicas":
// el registro simplemente se quita.
export const quitarActividadDeHoy = enSerie(async (tipo, refId) => {
  await migrarClaveVieja();
  const fecha = hoy();
  const clave = claveDelAnio(fecha);
  const todas = await leerClave(clave);
  const quedan = todas.filter(
    (a) => !(a.tipo === tipo && a.refId === refId && a.fecha === fecha),
  );
  if (quedan.length !== todas.length)
    await AsyncStorage.setItem(clave, JSON.stringify(quedan));
});
