// Pruebas de la hora de 12 horas de las alarmas (JS puro).
//   npm run test:hora
import assert from "node:assert/strict";
import { a12, a24, fraseHora, momentoDelDia, sumarMinutos, textoHora12 } from "../src/utils/hora12.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

prueba("12 a. m. es medianoche y 12 p. m. es mediodía", () => {
  assert.equal(a24(12, false), 0);
  assert.equal(a24(12, true), 12);
  assert.deepEqual(a12(0), { hora12: 12, pm: false });
  assert.deepEqual(a12(12), { hora12: 12, pm: true });
});

prueba("ida y vuelta 0-23 ↔ 12 h sin perder nada", () => {
  for (let h = 0; h < 24; h++) {
    const { hora12, pm } = a12(h);
    assert.equal(a24(hora12, pm), h);
  }
});

prueba("texto con a. m. / p. m.", () => {
  assert.equal(textoHora12(6, 5), "6:05 a. m.");
  assert.equal(textoHora12(18, 0), "6:00 p. m.");
  assert.equal(textoHora12(0, 30), "12:30 a. m.");
  assert.equal(textoHora12(12, 15), "12:15 p. m.");
});

prueba("mañana, tarde y noche en palabras", () => {
  assert.equal(fraseHora(6, 30), "6:30 de la mañana");
  assert.equal(fraseHora(18, 0), "6:00 de la tarde");
  assert.equal(fraseHora(21, 0), "9:00 de la noche");
  assert.equal(fraseHora(3, 0), "3:00 de la madrugada");
  assert.equal(fraseHora(12, 0), "12:00 del mediodía");
  assert.equal(fraseHora(0, 0), "12:00 de la medianoche");
  assert.equal(momentoDelDia(12, 30), "tarde");
});

prueba("ajustar minutos da la vuelta al día", () => {
  assert.deepEqual(sumarMinutos(6, 0, -1), { hora: 5, minuto: 59 });
  assert.deepEqual(sumarMinutos(23, 59, 1), { hora: 0, minuto: 0 });
  assert.deepEqual(sumarMinutos(0, 0, -1), { hora: 23, minuto: 59 });
});

console.log(`\n${ok} pruebas OK`);
