import { getRegistrosDelDia, getAjustesComida, totalesDelDia } from "../storage/comida";
import { aplicarCierre, getJuego } from "../storage/juego";
import { getPlan } from "../storage/plan";
import { diaAnterior, diasDeLaSemana, hoy, sumarDias } from "../utils/fechas";
import { calcularDanio, limitarValor } from "./reglas";

// Cierre del día (el "cron" de Habitica). Corre al abrir la app y evalúa los
// días que pasaron desde el último cierre (máximo una semana hacia atrás):
//
// - Cada hábito diario (meta 7/7) que no marcaste ese día quita salud.
// - Los hábitos con meta semanal se evalúan el domingo: quita salud por cada
//   día que faltó para la meta.
// - Un día con 2+ comidas registradas y calorías dentro de ±10% de tu meta
//   da un bonus de "día balanceado".
//
// Un hábito solo se evalúa desde el día siguiente a que el juego lo vio por
// primera vez: crear un hábito hoy no te castiga por los días anteriores.

const MAX_DIAS = 7;
let enCurso = null;

export function ejecutarCierre() {
  if (!enCurso) {
    enCurso = cerrar()
      .catch((e) => console.log("Error en el cierre del día:", e?.message))
      .finally(() => {
        enCurso = null;
      });
  }
  return enCurso;
}

// Solo en desarrollo web: permite probar el cierre desde la consola.
if (typeof __DEV__ !== "undefined" && __DEV__ && typeof window !== "undefined") {
  globalThis.__juegoCierre = ejecutarCierre;
}

async function cerrar() {
  const fechaHoy = hoy();
  const ayer = diaAnterior(fechaHoy);
  const [juego, plan] = await Promise.all([getJuego(), getPlan()]);
  if (juego.ultimoCierre && juego.ultimoCierre >= ayer) return;

  const activos = plan.habitos.filter((h) => h.estado === "activo");
  const vistos = {};
  for (const h of activos) {
    if (!juego.habitosVistos?.[h.id]) vistos[h.id] = fechaHoy;
  }

  // Primera vez: no hay nada que evaluar todavía
  if (!juego.ultimoCierre) {
    await aplicarCierre({ fecha: ayer, vistos });
    return;
  }

  // Días a evaluar: del siguiente al último cierre hasta ayer (máx. una semana)
  let desde = sumarDias(juego.ultimoCierre, 1);
  const limite = sumarDias(fechaHoy, -MAX_DIAS);
  if (desde < limite) desde = limite;
  const dias = [];
  for (let d = desde; d <= ayer; d = sumarDias(d, 1)) dias.push(d);

  const valores = { ...juego.valores };
  const danios = [];
  const visto = (h) => juego.habitosVistos?.[h.id] ?? vistos[h.id];

  for (const dia of dias) {
    for (const h of activos) {
      // Se evalúa desde el día SIGUIENTE a verlo por primera vez
      if (!(visto(h) < dia)) continue;

      if (h.metaSemanal >= 7) {
        if (h.dias[dia]) continue;
        const { danio, deltaValor } = calcularDanio({ valor: valores[h.id] ?? 0, ancla: h.ancla });
        valores[h.id] = limitarValor((valores[h.id] ?? 0) + deltaValor);
        danios.push({ id: h.id, nombre: h.nombre, danio, deltaValor });
        continue;
      }

      // Meta semanal: se revisa el domingo, con los días que contaban
      const semana = diasDeLaSemana(new Date(`${dia}T12:00:00`));
      if (dia !== semana[6]) continue;
      const evaluables = semana.filter((f) => f > visto(h));
      const hechos = evaluables.filter((f) => h.dias[f]).length;
      const meta = Math.min(h.metaSemanal, evaluables.length);
      const faltan = Math.max(0, meta - hechos);
      for (let i = 0; i < faltan; i++) {
        const { danio, deltaValor } = calcularDanio({ valor: valores[h.id] ?? 0, ancla: h.ancla });
        valores[h.id] = limitarValor((valores[h.id] ?? 0) + deltaValor);
        danios.push({ id: h.id, nombre: h.nombre, danio, deltaValor });
      }
    }
  }

  // Bonus por días balanceados en comida
  const bonus = [];
  const ajustes = await getAjustesComida();
  const metaKcal = ajustes?.metas?.calorias;
  if (metaKcal) {
    for (const dia of dias) {
      const registros = await getRegistrosDelDia(dia);
      if (registros.length < 2) continue;
      const { calorias } = totalesDelDia(registros);
      if (Math.abs(calorias - metaKcal) <= metaKcal * 0.1) {
        bonus.push({ tipo: "dia_balanceado", item: { id: `balance-${dia}`, nombre: "Día balanceado" } });
      }
    }
  }

  await aplicarCierre({ fecha: ayer, danios, bonus, vistos });
}
