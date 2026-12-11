// Pruebas de Tareas → Google Calendar (sin red ni base de datos).
//   npm run test:google
import assert from "node:assert/strict";
import { cifrar, descifrar } from "../src/server/cifrado.ts";
import { eventoDeTarea, hoyEn, huellaDe, planSincronizacion, zonaValida } from "../src/server/planGoogle.ts";

let ok = 0;
async function prueba(nombre, fn) {
  await fn();
  ok++;
  console.log("✓", nombre);
}

const ZONA = "America/Bogota";
const HOY = "2026-12-11";
const tarea = (id, extra = {}) => ({ id, nombre: `Tarea ${id}`, prioridad: "Media", completada: false, ...extra });
const mapeoDe = (t, eventoId = `ev-${t.id}`) => ({
  tarea_id: t.id,
  evento_id: eventoId,
  huella: huellaDe(eventoDeTarea(t, ZONA)),
  completada: !!t.completada,
  fecha: t.fecha,
});

await prueba("sin hora → evento de todo el día con fin al día siguiente (exclusivo)", () => {
  const e = eventoDeTarea(tarea("a", { fecha: "2026-12-31" }), ZONA);
  assert.deepEqual(e.start, { date: "2026-12-31" });
  assert.deepEqual(e.end, { date: "2027-01-01" });
  assert.equal(e.summary, "Tarea a");
  assert.deepEqual(e.reminders, { useDefault: false, overrides: [] });
  assert.equal(e.extendedProperties.private.tareaId, "a");
});

await prueba("con hora → hora local + zona, duración propia o 1 h, y cruza la medianoche", () => {
  const e = eventoDeTarea(tarea("b", { fecha: HOY, hora: "3:30 PM", duracion: 90 }), ZONA);
  assert.deepEqual(e.start, { dateTime: "2026-12-11T15:30:00", timeZone: ZONA });
  assert.deepEqual(e.end, { dateTime: "2026-12-11T17:00:00", timeZone: ZONA });
  const sinDuracion = eventoDeTarea(tarea("c", { fecha: HOY, hora: "11:30 PM" }), ZONA);
  assert.deepEqual(sinDuracion.end, { dateTime: "2026-12-12T00:30:00", timeZone: ZONA });
  const medianoche = eventoDeTarea(tarea("d", { fecha: HOY, hora: "12:00 AM" }), ZONA);
  assert.equal(medianoche.start.dateTime, "2026-12-11T00:00:00");
});

await prueba("completada lleva ✓ y la prioridad va en la descripción", () => {
  const e = eventoDeTarea(tarea("e", { fecha: HOY, completada: true, prioridad: "Alta" }), ZONA);
  assert.equal(e.summary, "✓ Tarea e");
  assert.match(e.description, /Prioridad: Alta/);
});

await prueba("plan: crea las nuevas con fecha, ignora las que no tienen fecha", () => {
  const tareas = [tarea("1", { fecha: HOY }), tarea("2"), tarea("3", { fecha: "mañana" }), null, { nombre: "sin id", fecha: HOY }];
  const p = planSincronizacion(tareas, [], HOY, ZONA);
  assert.deepEqual(p.crear.map((x) => x.tarea.id), ["1"]);
  assert.deepEqual([p.actualizar.length, p.borrar.length, p.olvidar.length], [0, 0, 0]);
});

await prueba("plan: solo actualiza si algo cambió (huella)", () => {
  const igual = tarea("1", { fecha: HOY, hora: "9:00 AM" });
  const antes = tarea("2", { fecha: HOY });
  const despues = { ...antes, nombre: "Renombrada", completada: true };
  const p = planSincronizacion([igual, despues], [mapeoDe(igual), mapeoDe(antes, "ev-x")], HOY, ZONA);
  assert.equal(p.crear.length, 0);
  assert.deepEqual(p.actualizar.map((x) => [x.tarea.id, x.eventoId, x.evento.summary]), [["2", "ev-x", "✓ Renombrada"]]);
});

await prueba("plan: tarea pendiente borrada (hoy o futura) → se borra de Google", () => {
  const futura = tarea("1", { fecha: "2026-12-20" });
  const deHoy = tarea("2", { fecha: HOY });
  const p = planSincronizacion([], [mapeoDe(futura), mapeoDe(deHoy)], HOY, ZONA);
  assert.deepEqual(p.borrar.map((x) => x.eventoId).sort(), ["ev-1", "ev-2"]);
  assert.equal(p.olvidar.length, 0);
});

await prueba("plan: completadas que la app limpió y tareas de días pasados se quedan en Google", () => {
  const completada = tarea("1", { fecha: HOY, completada: true });
  const vieja = tarea("2", { fecha: "2026-12-01" });
  const p = planSincronizacion([], [mapeoDe(completada), mapeoDe(vieja)], HOY, ZONA);
  assert.deepEqual(p.olvidar.sort(), ["1", "2"]);
  assert.equal(p.borrar.length, 0);
});

await prueba("plan: le quitaste la fecha a una tarea → sale de Google", () => {
  const conFecha = tarea("1", { fecha: HOY });
  const p = planSincronizacion([{ ...conFecha, fecha: null }], [mapeoDe(conFecha)], HOY, ZONA);
  assert.deepEqual(p.borrar, [{ tareaId: "1", eventoId: "ev-1" }]);
});

await prueba("plan: valor raro en la nube (null, objeto) no rompe", () => {
  for (const raro of [null, {}, "texto", 5]) {
    const p = planSincronizacion(raro, [], HOY, ZONA);
    assert.equal(p.crear.length + p.actualizar.length + p.borrar.length, 0);
  }
});

await prueba("zona: hoy en Bogotá aunque en UTC ya sea mañana; zonas inválidas no pasan", () => {
  assert.equal(hoyEn(ZONA, new Date("2026-12-12T03:00:00Z")), "2026-12-11");
  assert.equal(zonaValida("America/Bogota"), true);
  assert.equal(zonaValida("Marte/Base"), false);
  assert.equal(zonaValida(""), false);
  assert.equal(zonaValida(42), false);
});

await prueba("cifrado: ida y vuelta, cada vez distinto, y no abre con otra clave ni alterado", async () => {
  const clave = "x".repeat(40);
  const a = await cifrar("1//refresh-token-de-google", clave);
  const b = await cifrar("1//refresh-token-de-google", clave);
  assert.notEqual(a, b);
  assert.ok(!a.includes("refresh"));
  assert.equal(await descifrar(a, clave), "1//refresh-token-de-google");
  await assert.rejects(descifrar(a, "y".repeat(40)));
  const alterado = a.slice(0, -3) + (a.endsWith("A") ? "BBB" : "AAA");
  await assert.rejects(descifrar(alterado, clave));
  await assert.rejects(cifrar("x", "corta"));
});

console.log(`\n${ok} pruebas OK`);
