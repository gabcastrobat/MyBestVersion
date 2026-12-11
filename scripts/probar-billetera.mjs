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
import {
  fechaDelMes,
  idGastoFijo,
  pendientesFijo,
  proximaFecha,
  sumarMes,
  totalMensual,
  ultimoMesAlCrear,
} from "../src/billetera/fijos.js";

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

// ---------- Pagar desde un bolsillo ----------

prueba("gasto desde un bolsillo baja el bolsillo, no el disponible", () => {
  const conPago = [...gastos, { id: "g3", descripcion: "Tiquete", monto: 200000, bolsilloId: "b1", fecha: "2026-12-11T15:00:00.000Z" }];
  assert.equal(saldoBolsillo("b1", billetera.movimientos, conPago), 50000);
  assert.deepEqual(saldos(billetera, conPago), {
    disponible: 627000, // igual que sin el pago
    enBolsillos: 650000, // 850.000 − 200.000
    total: 1277000,
  });
});

prueba("borrar un bolsillo con gastos devuelve solo lo que le quedaba", () => {
  const conPago = [...gastos, { id: "g3", monto: 200000, bolsilloId: "b1" }];
  const antes = saldos(billetera, conPago);
  // Lo que hace eliminarBolsillo: quita bolsillo y movimientos, desvincula gastos
  const sinViaje = {
    ...billetera,
    bolsillos: billetera.bolsillos.filter((b) => b.id !== "b1"),
    movimientos: billetera.movimientos.filter((m) => m.bolsilloId !== "b1"),
  };
  const desvinculados = conPago.map((g) => (g.bolsilloId === "b1" ? { ...g, bolsilloId: null } : g));
  const despues = saldos(sinViaje, desvinculados);
  assert.equal(despues.disponible - antes.disponible, 50000); // lo que quedaba en Viaje
  assert.equal(despues.total, antes.total);
});

prueba("gasto de un bolsillo que ya no existe cuenta como del disponible", () => {
  const huerfano = [...gastos, { id: "g4", monto: 1000, bolsilloId: "borrado" }];
  assert.equal(saldos(billetera, huerfano).disponible, 626000);
});

prueba("pagar desde bolsillo: no más de lo que tiene", () => {
  assert.match(errorMovimiento({ tipo: "pagar", monto: 60000, disponible: 0, saldo: 50000 }), /solo tiene \$50.000/);
  assert.equal(errorMovimiento({ tipo: "pagar", monto: 50000, disponible: 0, saldo: 50000 }), null);
});

prueba("últimos movimientos dicen de qué bolsillo salió el gasto", () => {
  const conPago = [{ id: "g3", descripcion: "Tiquete", monto: 1, categoria: "Ocio", bolsilloId: "b1", fecha: "2027-01-01T00:00:00.000Z" }];
  assert.equal(ultimosMovimientos(billetera, conPago, 1)[0].detalle, "Ocio · de Viaje");
});

// ---------- Gastos fijos ----------

prueba("día 31 en febrero y en meses de 30 cae en el último día", () => {
  assert.equal(fechaDelMes(31, "2027-02"), "2027-02-28");
  assert.equal(fechaDelMes(31, "2028-02"), "2028-02-29");
  assert.equal(fechaDelMes(31, "2026-11"), "2026-11-30");
  assert.equal(fechaDelMes(5, "2026-12"), "2026-12-05");
});

prueba("sumarMes cruza de año", () => {
  assert.equal(sumarMes("2026-12", 1), "2027-01");
  assert.equal(sumarMes("2027-01", -1), "2026-12");
});

prueba("pendientes: se pone al día de varios meses y no registra lo que no ha llegado", () => {
  const fijo = { id: "f1", dia: 5, ultimoMes: "2026-09" };
  assert.deepEqual(pendientesFijo(fijo, "2026-12-11"), [
    { mes: "2026-10", fecha: "2026-10-05" },
    { mes: "2026-11", fecha: "2026-11-05" },
    { mes: "2026-12", fecha: "2026-12-05" },
  ]);
  assert.deepEqual(pendientesFijo({ ...fijo, dia: 20 }, "2026-12-11").map((p) => p.mes), ["2026-10", "2026-11"]);
  assert.deepEqual(pendientesFijo({ ...fijo, ultimoMes: "2026-12" }, "2026-12-11"), []);
});

prueba("pendientes: máximo 12 meses hacia atrás", () => {
  const lista = pendientesFijo({ id: "f1", dia: 1, ultimoMes: "2020-01" }, "2026-12-11");
  assert.equal(lista.length, 12);
  assert.equal(lista[0].mes, "2026-01");
});

prueba("al crear: si el día ya pasó, depende de si ya lo pagaste", () => {
  assert.equal(ultimoMesAlCrear(5, "2026-12-11", true), "2026-12");
  assert.equal(ultimoMesAlCrear(5, "2026-12-11", false), "2026-11");
  // Día que no ha llegado: este mes queda pendiente pase lo que pase
  assert.equal(ultimoMesAlCrear(20, "2026-12-11", true), "2026-11");
  // Creado sin pagar: el próximo aplicar lo registra hoy
  assert.deepEqual(pendientesFijo({ dia: 5, ultimoMes: "2026-11" }, "2026-12-11").map((p) => p.fecha), ["2026-12-05"]);
});

prueba("próxima fecha de pago", () => {
  assert.equal(proximaFecha({ dia: 5, ultimoMes: "2026-12" }, "2026-12-11"), "2027-01-05");
  assert.equal(proximaFecha({ dia: 20, ultimoMes: "2026-11" }, "2026-12-11"), "2026-12-20");
  assert.equal(proximaFecha({ dia: 31, ultimoMes: "2027-01" }, "2027-01-31"), "2027-02-28");
});

prueba("id del gasto fijo es el mismo en todos los celulares", () => {
  assert.equal(idGastoFijo("f1", "2026-12"), "fijo-f1-2026-12");
});

prueba("total mensual de fijos", () => {
  assert.equal(totalMensual([{ monto: 900000 }, { monto: 45000 }]), 945000);
});

console.log(`\n${ok} pruebas OK`);
