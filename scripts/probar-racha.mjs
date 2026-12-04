// Pruebas de la racha general (JS puro).
//   npm run test:racha
import assert from "node:assert/strict";
import {
  avisoManana,
  avisoNocheHoy,
  calcularRacha,
  diasActivos,
  fraseRacha,
  habitosQueTocan,
  siguienteHito,
  ultimosDias,
} from "../src/racha/calculo.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

const HOY = "2026-12-04"; // viernes
const set = (...f) => new Set(f);

prueba("sin nada: racha 0, sin peligro", () => {
  assert.deepEqual(calcularRacha(set(), HOY), {
    actual: 0,
    mejor: 0,
    hoyHecho: false,
    enPeligro: false,
  });
});

prueba("hoy y los 2 días antes: racha 3", () => {
  const r = calcularRacha(set("2026-12-02", "2026-12-03", HOY), HOY);
  assert.equal(r.actual, 3);
  assert.equal(r.hoyHecho, true);
  assert.equal(r.enPeligro, false);
});

prueba("hoy todavía no: cuenta desde ayer y está en peligro", () => {
  const r = calcularRacha(set("2026-12-02", "2026-12-03"), HOY);
  assert.equal(r.actual, 2);
  assert.equal(r.hoyHecho, false);
  assert.equal(r.enPeligro, true);
});

prueba("un hueco corta la racha", () => {
  const r = calcularRacha(set("2026-12-01", "2026-12-03", HOY), HOY);
  assert.equal(r.actual, 2);
});

prueba("ayer sin nada y hoy sin nada: racha 0", () => {
  const r = calcularRacha(set("2026-12-01", "2026-12-02"), HOY);
  assert.equal(r.actual, 0);
  assert.equal(r.enPeligro, false);
  assert.equal(r.mejor, 2);
});

prueba("mejor racha cruza meses y años", () => {
  const r = calcularRacha(
    set("2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", HOY),
    HOY,
  );
  assert.equal(r.mejor, 4);
  assert.equal(r.actual, 1);
});

prueba("días futuros (reloj adelantado en otro celular) no inflan nada", () => {
  const r = calcularRacha(set(HOY, "2026-12-05", "2026-12-06"), HOY);
  assert.equal(r.actual, 1);
  assert.equal(r.mejor, 1);
});

prueba("diasActivos junta hábitos y solo los tipos que cuentan", () => {
  const plan = { habitos: [{ dias: { "2026-12-01": "minimo" } }] };
  const actividades = [
    { tipo: "tarea", fecha: "2026-12-02" },
    { tipo: "rutina", fecha: "2026-11-30" }, // nombre viejo de hábito
    { tipo: "comida", fecha: "2026-12-03" }, // comer no cuenta
    { tipo: "bitacora", fecha: "2026-12-03" },
    { tipo: "enfoque", fecha: HOY },
  ];
  const dias = diasActivos(plan, actividades);
  assert.deepEqual([...dias].sort(), ["2026-11-30", "2026-12-01", "2026-12-02", HOY]);
});

prueba("diasActivos aguanta plan nulo y actividades rotas", () => {
  assert.equal(diasActivos(null, [null, { tipo: "tarea" }]).size, 0);
});

prueba("ultimosDias: de más viejo a hoy", () => {
  const u = ultimosDias(set(HOY, "2026-12-01"), HOY, 7);
  assert.equal(u.length, 7);
  assert.equal(u[0].fecha, "2026-11-28");
  assert.equal(u[6].fecha, HOY);
  assert.deepEqual(
    u.map((d) => d.activo),
    [false, false, false, true, false, false, true],
  );
});

prueba("siguienteHito", () => {
  assert.equal(siguienteHito(0), 3);
  assert.equal(siguienteHito(3), 7);
  assert.equal(siguienteHito(29), 30);
  assert.equal(siguienteHito(5000), null);
});

prueba("fraseRacha según el estado", () => {
  assert.match(fraseRacha({ actual: 0, mejor: 0, hoyHecho: false }), /arranca/);
  assert.match(fraseRacha({ actual: 4, mejor: 9, hoyHecho: false }), /5 días/);
  assert.match(fraseRacha({ actual: 7, mejor: 7, hoyHecho: true }), /Hito/);
  assert.match(fraseRacha({ actual: 9, mejor: 9, hoyHecho: true }), /mejor racha/);
  assert.match(fraseRacha({ actual: 5, mejor: 20, hoyHecho: true }), /Faltan 2 días para 7/);
});

prueba("aviso de la noche: con racha dice cuánto pierdes y lo más rápido", () => {
  const a = avisoNocheHoy({ actual: 12 }, ["Leer 10 páginas", "Correr"]);
  assert.match(a.titulo, /12 días/);
  assert.match(a.cuerpo, /Leer 10 páginas/);
  const sinNada = avisoNocheHoy({ actual: 0 }, []);
  assert.match(sinNada.cuerpo, /versión mínima/);
});

prueba("aviso de la mañana cuenta los hábitos que tocan ese día", () => {
  const plan = {
    habitos: [
      { estado: "activo", metaSemanal: 7, diasProgramados: null }, // diario
      { estado: "activo", metaSemanal: 3, diasProgramados: [1, 3, 5] }, // L-M-V
      { estado: "activo", metaSemanal: 3, diasProgramados: [0] }, // domingo
      { estado: "automatico", metaSemanal: 7, diasProgramados: null },
    ],
  };
  assert.equal(habitosQueTocan(plan, HOY).length, 2); // viernes
  assert.equal(habitosQueTocan(plan, "2026-12-06").length, 2); // domingo
  assert.equal(habitosQueTocan(null, HOY).length, 0);
  assert.match(avisoManana(2, 5).cuerpo, /2 hábitos.*5 días/);
  assert.match(avisoManana(0, null).cuerpo, /no tienes hábitos fijos/);
});

console.log(`\n${ok} pruebas OK`);
