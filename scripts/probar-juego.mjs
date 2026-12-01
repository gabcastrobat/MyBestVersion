// Pruebas rápidas de las reglas del juego y de las metas de comida (JS puro).
//   node scripts/probar-juego.mjs
import assert from "node:assert/strict";
import { calcularMetas } from "../src/comida/metas.js";
import {
  SALUD_MAX,
  calcularDanio,
  calcularGanancia,
  delta,
  logrosNuevos,
  restarSalud,
  sumarXp,
  xpParaSubir,
} from "../src/juego/reglas.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}
const sinCritico = () => 0.99;
const conCritico = () => 0;

prueba("curva de XP igual a la de Habitica", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 10, 20].map(xpParaSubir), [25, 50, 75, 100, 150, 210, 260, 440]);
});

prueba("una tarea Media nueva da 9 XP y 1,5 de oro", () => {
  const g = calcularGanancia({ tipo: "tarea", item: { prioridad: "Media" }, azar: sinCritico });
  assert.equal(g.xp, 9);
  assert.equal(g.oro, 1.5);
  assert.equal(g.deltaValor, 0);
});

prueba("tarea Alta vale el doble que Baja", () => {
  const alta = calcularGanancia({ tipo: "tarea", item: { prioridad: "Alta" }, azar: sinCritico });
  const baja = calcularGanancia({ tipo: "tarea", item: { prioridad: "Baja" }, azar: sinCritico });
  assert.equal(alta.xp, baja.xp * 2);
});

prueba("golpe crítico: 50% más", () => {
  const g = calcularGanancia({ tipo: "tarea", item: { prioridad: "Alta" }, azar: conCritico });
  assert.equal(g.critico, true);
  assert.equal(g.xp, 18);
});

prueba("un hábito que siempre haces rinde menos (valor alto)", () => {
  const nuevo = calcularGanancia({ tipo: "habito", item: { marca: "completo" }, valor: 0, azar: sinCritico });
  const gastado = calcularGanancia({ tipo: "habito", item: { marca: "completo" }, valor: 15, azar: sinCritico });
  assert.ok(gastado.xp < nuevo.xp);
  assert.ok(nuevo.deltaValor > 0);
});

prueba("versión mínima vale la mitad", () => {
  const c = calcularGanancia({ tipo: "habito", item: { marca: "completo" }, azar: sinCritico });
  const m = calcularGanancia({ tipo: "habito", item: { marca: "minimo" }, azar: sinCritico });
  assert.ok(Math.abs(m.xp - c.xp / 2) <= 1);
});

prueba("la racha suma al menos +1 de oro", () => {
  const sin = calcularGanancia({ tipo: "habito", item: {}, racha: 0, azar: sinCritico });
  const con = calcularGanancia({ tipo: "habito", item: {}, racha: 3, azar: sinCritico });
  assert.equal(Math.round((con.oro - sin.oro) * 100) / 100, 1);
});

prueba("valor siempre acotado", () => {
  assert.equal(delta(1000), delta(21.27));
  assert.equal(delta(-1000), delta(-47.27));
});

prueba("daño: 2 normal, 3 ancla, y crece si sigues fallando", () => {
  assert.equal(calcularDanio({ valor: 0 }).danio, 2);
  assert.equal(calcularDanio({ valor: 0, ancla: true }).danio, 3);
  assert.ok(calcularDanio({ valor: -20 }).danio > 2);
  assert.ok(calcularDanio({ valor: 0 }).deltaValor < 0);
});

prueba("subir de nivel cura y arrastra la XP sobrante", () => {
  const r = sumarXp({ nivel: 1, xp: 20, salud: 10 }, 60);
  assert.equal(r.nivel, 3);
  assert.equal(r.xp, 5);
  assert.equal(r.salud, SALUD_MAX);
});

prueba("deshacer puede bajar de nivel pero nunca a XP negativa en nivel 1", () => {
  const r = sumarXp({ nivel: 2, xp: 3, salud: 50 }, -10);
  assert.equal(r.nivel, 1);
  assert.equal(r.xp, 18);
  assert.equal(sumarXp({ nivel: 1, xp: 3, salud: 50 }, -10).xp, 0);
});

prueba("desmayo: baja un nivel, pierde el oro, salud llena", () => {
  const r = restarSalud({ nivel: 4, xp: 30, oro: 80, salud: 3 }, 5);
  assert.deepEqual(
    { nivel: r.nivel, xp: r.xp, oro: r.oro, salud: r.salud, desmayo: r.desmayo },
    { nivel: 3, xp: 0, oro: 0, salud: SALUD_MAX, desmayo: true },
  );
  assert.equal(restarSalud({ nivel: 1, xp: 0, oro: 0, salud: 2 }, 5).nivel, 1);
});

prueba("logros nuevos solo una vez", () => {
  const e = { nivel: 5, contadores: { total: 1, comida: 1 }, logros: {} };
  const ids = logrosNuevos(e).map((l) => l.id);
  assert.deepEqual(ids.sort(), ["comida_1", "nivel_5", "primer_paso"]);
  assert.equal(logrosNuevos({ ...e, logros: Object.fromEntries(ids.map((i) => [i, "x"])) }).length, 0);
});

prueba("metas Mifflin-St Jeor (mujer 30 años, 165 cm, 60 kg, moderada, mantener)", () => {
  const m = calcularMetas({ sexo: "mujer", edad: 30, alturaCm: 165, pesoKg: 60, actividad: "moderado", objetivo: "mantener" });
  // basal = 600 + 1031,25 - 150 - 161 = 1320,25 → ×1,55 = 2046 → 2050
  assert.equal(m.calorias, 2050);
  assert.equal(m.proteina, 96);
  assert.equal(m.aguaMl, 2000);
  assert.equal(m.proteina * 4 + m.carbohidratos * 4 + m.grasa * 9 - m.calorias < 10, true);
});

prueba("metas nunca bajan del mínimo seguro", () => {
  const m = calcularMetas({ sexo: "mujer", edad: 70, alturaCm: 145, pesoKg: 40, actividad: "sedentario", objetivo: "bajar" });
  assert.equal(m.calorias, 1200);
});

console.log(`\n${ok} pruebas OK`);
