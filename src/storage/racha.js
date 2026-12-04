import AsyncStorage from "@react-native-async-storage/async-storage";
import { calcularRacha, diasActivos, ultimosDias } from "../racha/calculo";
import { hoy } from "../utils/fechas";
import { minutosDelDia } from "../utils/horas";
import { tareasDeHoy } from "../utils/tareasProgramadas";
import { getActividades } from "./actividades";
import { getPlan, habitosDeHoy } from "./plan";
import { getTareas } from "./tareas";

// Estado de la racha general + el avance de hoy, todo en una sola lectura.
// Lo usan la tarjeta de Hoy, la pantalla Racha, los recordatorios y los
// widgets (que corren sin la app abierta, por eso aquí no hay React).
//
// Solo lee (no crea el plan si no existe): así un widget actualizándose en
// segundo plano no puede pisar un cambio que estés haciendo en la app.

const ORDEN_PRIORIDAD = { Alta: 0, Media: 1, Baja: 2 };

const VACIO = {
  conSesion: false,
  racha: { actual: 0, mejor: 0, hoyHecho: false, enPeligro: false },
  hechos: 0,
  total: 0,
  pendientes: [],
  pendientesItems: [],
  plan: null,
};

/**
 * @returns {Promise<{
 *   conSesion: boolean,
 *   racha: { actual, mejor, hoyHecho, enPeligro },
 *   semana: Array<{ fecha, activo }>,   // últimos 7 días
 *   mes: Array<{ fecha, activo }>,      // últimos 28 días
 *   hechos: number, total: number,
 *   pendientes: string[],   // nombres de lo que falta hoy, lo más próximo primero
 *   pendientesItems: Array<{ tipo: "habito" | "tarea", id, nombre }>,  // lo mismo, con id
 *   plan: object | null,
 * }>}
 */
export async function getEstadoRacha() {
  // Sin sesión no hay datos (se borran al salir): los widgets lo dicen así
  const conSesion = !!(await AsyncStorage.getItem("sesion_usuario"));
  if (!conSesion) {
    return {
      ...VACIO,
      semana: ultimosDias(new Set(), hoy(), 7),
      mes: ultimosDias(new Set(), hoy(), 28),
    };
  }

  const hoyStr = hoy();
  // Sin plan guardado todavía, getPlan() lo crearía (escribe): aquí no
  const hayPlan = (await AsyncStorage.getItem("plan_mejora")) !== null;
  const [plan, actividades, tareas] = await Promise.all([
    hayPlan ? getPlan().catch(() => null) : null,
    getActividades().catch(() => []),
    getTareas().catch(() => []),
  ]);

  const activos = diasActivos(plan, actividades);
  const racha = calcularRacha(activos, hoyStr);

  // Avance de hoy: lo mismo que muestra la pantalla Hoy
  const habitos = (plan ? habitosDeHoy(plan) : []).sort(
    (a, b) => minutosDelDia(a.hora) - minutosDelDia(b.hora),
  );
  const deHoy = tareasDeHoy(tareas, hoyStr).sort(
    (a, b) =>
      (ORDEN_PRIORIDAD[a.prioridad] ?? 3) - (ORDEN_PRIORIDAD[b.prioridad] ?? 3),
  );
  const hechos =
    habitos.filter((h) => h.dias[hoyStr]).length +
    deHoy.filter((t) => t.completada).length;
  // Lo que falta hoy, con tipo e id para poder marcarlo desde el widget
  const pendientesItems = [
    ...habitos
      .filter((h) => !h.dias[hoyStr])
      .map((h) => ({ tipo: "habito", id: h.id, nombre: h.nombre })),
    ...deHoy
      .filter((t) => !t.completada)
      .map((t) => ({ tipo: "tarea", id: t.id, nombre: t.nombre })),
  ];

  return {
    conSesion,
    racha,
    semana: ultimosDias(activos, hoyStr, 7),
    mes: ultimosDias(activos, hoyStr, 28),
    hechos,
    total: habitos.length + deHoy.length,
    pendientes: pendientesItems.map((p) => p.nombre),
    pendientesItems,
    plan,
  };
}
