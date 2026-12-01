import { hoy } from "../utils/fechas";
import { cerrarDias } from "./personaje";
import { getPlan } from "./plan";

// El "cron" de Habitica: al abrir la app en un día nuevo, revisa los días que
// pasaron y quita vida por los hábitos diarios que no se cumplieron.
// Vive aparte de personaje.js porque necesita leer el plan, y plan.js ya
// importa personaje.js (así se evita una importación circular).

let revisadoHoy = null;
let enCurso = null;

/**
 * Se puede llamar muchas veces: solo trabaja una vez por día.
 * @returns {Promise<{ dias: object[], efecto: object } | null>}
 */
export function cerrarDiasPendientes() {
  const fecha = hoy();
  if (revisadoHoy === fecha) return Promise.resolve(null);
  if (enCurso) return enCurso;
  enCurso = (async () => {
    try {
      const plan = await getPlan();
      const r = await cerrarDias(plan.habitos);
      revisadoHoy = fecha;
      return r;
    } catch (e) {
      console.log("Error en el cierre del día:", e);
      return null;
    } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}
