// Pruebas de las cuentas de la billetera (JS puro).
//   npm run test:billetera
import assert from "node:assert/strict";
import {
  avanceMeta,
  baseParaDisponible,
  errorMovimiento,
  flujo,
  pesos,
  saldoBolsillo,
  saldos,
  ultimosMovimientos,
} from "../src/billetera/calculo.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

const gastos = [
  { id: "g1", descripcion: "Almuerzo", monto: 20000, categoria: "Comida", fecha: "2026-12-10T17:00:00.000Z" },
  { id: "g2", descripcion: "Bus", monto: 3000, categoria: "Transporte", fecha: "2026-12-11T13:00:00.000Z" },
];
const billetera = {
  base: 0,
  ingresos: [{ id: "i1", descripcion: "Sueldo", monto: 1500000, categoria: "Salario", fecha: "2026-12-01T15:00:00.000Z" }],
  bolsillos: [
    { id: "b1", nombre: "Viaje", meta: 1000000 },
    { id: "b2", nombre: "Arriendo", meta: null },
  ],
  movimientos: [
    { id: "m1", bolsilloId: "b1", tipo: "guardar", monto: 300000, fecha: "2026-12-02T15:00:00.000Z" },
    { id: "m2", bolsilloId: "b1", tipo: "sacar", monto: 50000, fecha: "2026-12-05T15:00:00.000Z" },
    { id: "m3", bolsilloId: "b2", tipo: "guardar", monto: 600000, fecha: "2026-12-03T15:00:00.000Z" },
  ],
};

prueba("billetera vacía y sin gastos: todo en 0", () => {
  assert.deepEqual(saldos({}, []), { disponible: 0, enBolsillos: 0, total: 0 });
});

prueba("saldo de un bolsillo = guardado − sacado", () => {
  assert.equal(saldoBolsillo("b1", billetera.movimientos), 250000);
  assert.equal(saldoBolsillo("b2", billetera.movimientos), 600000);
  assert.equal(saldoBolsillo("nada", billetera.movimientos), 0);
});

prueba("disponible = ingresos − gastos − bolsillos; total los incluye", () => {
  // 1.500.000 − 23.000 − 850.000
  assert.deepEqual(saldos(billetera, gastos), {
    disponible: 627000,
    enBolsillos: 850000,
    total: 1477000,
  });
});

prueba("movimientos de un bolsillo borrado no cuentan", () => {
  const huerfano = {
    ...billetera,
    movimientos: [...billetera.movimientos, { id: "x", bolsilloId: "borrado", tipo: "guardar", monto: 999 }],
  };
  assert.equal(saldos(huerfano, gastos).enBolsillos, 850000);
});

prueba("ajustar el saldo: la base deja el disponible en lo que dices", () => {
  const base = baseParaDisponible(billetera, gastos, 700000);
  assert.equal(base, 73000);
  assert.equal(saldos({ ...billetera, base }, gastos).disponible, 700000);
});

prueba("ajustar con gastos viejos sin ingresos (arranca negativo)", () => {
  const sinIngresos = { base: 0, ingresos: [], bolsillos: [], movimientos: [] };
  assert.equal(saldos(sinIngresos, gastos).disponible, -23000);
  const base = baseParaDisponible(sinIngresos, gastos, 50000);
  assert.equal(saldos({ ...sinIngresos, base }, gastos).disponible, 50000);
});

prueba("no se puede guardar más de lo disponible ni sacar más de lo que hay", () => {
  assert.equal(errorMovimiento({ tipo: "guardar", monto: 100, disponible: 100, saldo: 0 }), null);
  assert.match(errorMovimiento({ tipo: "guardar", monto: 101, disponible: 100, saldo: 0 }), /Solo tienes \$100/);
  assert.match(errorMovimiento({ tipo: "guardar", monto: 1, disponible: -5, saldo: 0 }), /No tienes plata/);
  assert.match(errorMovimiento({ tipo: "sacar", monto: 51, disponible: 0, saldo: 50 }), /solo tiene \$50/);
  assert.equal(errorMovimiento({ tipo: "sacar", monto: 50, disponible: 0, saldo: 50 }), null);
  assert.match(errorMovimiento({ tipo: "sacar", monto: 0, disponible: 0, saldo: 50 }), /mayor que 0/);
});

prueba("centavos sin colas de coma flotante", () => {
  const b = { base: 0.1, ingresos: [{ monto: 0.2 }], bolsillos: [], movimientos: [] };
  assert.equal(saldos(b, []).disponible, 0.3);
});

prueba("avance de la meta entre 0 y 1; sin meta = null", () => {
  assert.equal(avanceMeta(250000, 1000000), 0.25);
  assert.equal(avanceMeta(2000000, 1000000), 1);
  assert.equal(avanceMeta(100, null), null);
});

prueba("flujo del periodo: entra, sale y neto", () => {
  const dia = (iso) => iso.slice(0, 10);
  assert.deepEqual(flujo(billetera.ingresos, gastos, "2026-12-01", "2027-01-01", dia), {
    entra: 1500000,
    sale: 23000,
    neto: 1477000,
  });
  assert.deepEqual(flujo(billetera.ingresos, gastos, "2026-12-11", "2026-12-12", dia), {
    entra: 0,
    sale: 3000,
    neto: -3000,
  });
});

prueba("últimos movimientos mezclados, del más nuevo al más viejo", () => {
  const lista = ultimosMovimientos(billetera, gastos, 4);
  assert.deepEqual(
    lista.map((m) => [m.tipo, m.monto]),
    [
      ["gasto", -3000],
      ["gasto", -20000],
      ["sacar", 50000],
      ["guardar", 600000],
    ],
  );
  assert.equal(lista[2].texto, "Sacaste de Viaje");
});

prueba("pesos: sin decimales y con signo", () => {
  assert.equal(pesos(1500000), "$1.500.000");
  assert.equal(pesos(-23000), "-$23.000");
});

console.log(`\n${ok} pruebas OK`);
