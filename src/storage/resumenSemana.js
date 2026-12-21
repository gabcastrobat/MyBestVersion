// Resumen semanal con IA: junta los números de los últimos 7 días, los
// manda al servidor (que llama a Gemini) y guarda la respuesta.
// Se guardan los últimos 8 y viajan entre dispositivos.

import { armarDatosSemana } from "../resumen/semana";
import almacen from "../sync/almacen";
import { ESPERA_LARGA_MS, llamar } from "../sync/api";
import { leerToken } from "../sync/token";
import { hoy } from "../utils/fechas";
import { getActividades } from "./actividades";
import { getBitacoras } from "./bitacoras";
import { getComida } from "./comida";
import { getSesiones } from "./enfoque";
import { getGastos } from "./gastos";
import { getPersonaje } from "./personaje";
import { getPlan } from "./plan";

const KEY = "resumenes_semana";
const MAXIMO = 8;

/** Resúmenes guardados, del más nuevo al más viejo. */
export async function getResumenes() {
  const raw = await almacen.getItem(KEY);
  const lista = raw ? JSON.parse(raw) : [];
  return Array.isArray(lista) ? lista : [];
}

/** Los números que se mandarían (útil para mostrar qué sale del teléfono). */
export async function datosDeLaSemana(hasta = hoy()) {
  const [plan, actividades, comida, gastos, bitacoras, enfoques, personaje] = await Promise.all([
    getPlan(),
    getActividades(),
    getComida(),
    getGastos(),
    getBitacoras(),
    getSesiones(),
    getPersonaje(),
  ]);
  return armarDatosSemana(
    { habitos: plan.habitos, actividades, comida, gastos, bitacoras, enfoques, personaje },
    hasta,
  );
}

/**
 * Pide un resumen nuevo de los 7 días que terminan hoy y lo guarda
 * (reemplaza el de hoy si ya había uno). Lanza ErrorApi si falla.
 */
export async function generarResumenSemana() {
  const datos = await datosDeLaSemana();
  const token = await leerToken();
  const r = await llamar("/resumen/semana", { metodo: "POST", token, cuerpo: { datos }, espera: ESPERA_LARGA_MS });
  const nuevo = { ...r, desde: datos.desde, hasta: datos.hasta, creadoEn: new Date().toISOString() };
  const lista = (await getResumenes()).filter((x) => x.hasta !== nuevo.hasta);
  await almacen.setItem(KEY, JSON.stringify([nuevo, ...lista].slice(0, MAXIMO)));
  return nuevo;
}
