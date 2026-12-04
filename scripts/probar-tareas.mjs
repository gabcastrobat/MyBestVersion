// Pruebas de las tareas programadas (JS puro).
//   node scripts/probar-tareas.mjs
import assert from "node:assert/strict";
import {
  avisosTareas,
  esProgramada,
  estaVencida,
  limpiarProgramacion,
  MAX_AVISOS_TAREAS,
  momentoAviso,
  programadasPorFecha,
  tareasDeHoy,
  tareasProgramadas,
} from "../src/utils/tareasProgramadas.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

const HOY = "2026-12-04";
const AHORA = new Date(2026, 11, 4, 10, 0, 0); // 4-dic-2026 10:00 AM, hora local

const t = (id, extra = {}) => ({
  id,
  nombre: `Tarea ${id}`,
  prioridad: "Media",
  completada: false,
  ...extra,
});

const vieja = t("vieja"); // sin fecha: tarea de hoy como siempre
const hoyTarde = t("hoyTarde", { fecha: HOY, hora: "3:00 PM", avisar: true });
const hoyTemprano = t("hoyTemprano", { fecha: HOY, hora: "7:00 AM", avisar: true });
const manana = t("manana", { fecha: "2026-12-05", hora: null, avisar: true });
const semana = t("semana", { fecha: "2026-12-11", hora: "9:30 PM", avisar: true });
const semanaTemprano = t("semanaTemprano", { fecha: "2026-12-11", hora: "6:00 AM", avisar: false });
const vencida = t("vencida", { fecha: "2026-12-01", hora: "8:00 AM", avisar: true });
const hechaAntes = t("hechaAntes", { fecha: "2026-12-20", completada: true, avisar: true });
const todas = [vieja, hoyTarde, hoyTemprano, manana, semana, semanaTemprano, vencida, hechaAntes];

prueba("programada = pendiente con fecha posterior a hoy", () => {
  assert.equal(esProgramada(vieja, HOY), false);
  assert.equal(esProgramada(hoyTarde, HOY), false);
  assert.equal(esProgramada(manana, HOY), true);
  assert.equal(esProgramada(vencida, HOY), false);
  // Completada antes de su día: ya no es programada, cuenta como de hoy
  assert.equal(esProgramada(hechaAntes, HOY), false);
});

prueba("hoy = todo menos lo programado a futuro", () => {
  const ids = tareasDeHoy(todas, HOY).map((x) => x.id);
  assert.deepEqual(ids, ["vieja", "hoyTarde", "hoyTemprano", "vencida", "hechaAntes"]);
});

prueba("vencida = pendiente y su día ya pasó", () => {
  assert.equal(estaVencida(vencida, HOY), true);
  assert.equal(estaVencida({ ...vencida, completada: true }, HOY), false);
  assert.equal(estaVencida(hoyTarde, HOY), false);
  assert.equal(estaVencida(vieja, HOY), false);
});

prueba("programadas ordenadas por fecha y hora (sin hora al final del día)", () => {
  const ids = tareasProgramadas(todas, HOY).map((x) => x.id);
  assert.deepEqual(ids, ["manana", "semanaTemprano", "semana"]);
});

prueba("momento del aviso: con hora, y sin hora a las 8:00 AM", () => {
  assert.deepEqual(momentoAviso(semana), new Date(2026, 11, 11, 21, 30));
  assert.deepEqual(momentoAviso(manana), new Date(2026, 11, 5, 8, 0));
  assert.deepEqual(momentoAviso({ fecha: HOY, hora: "12:15 AM" }), new Date(2026, 11, 4, 0, 15));
  assert.deepEqual(momentoAviso({ fecha: HOY, hora: "12:15 PM" }), new Date(2026, 11, 4, 12, 15));
});

prueba("avisos: solo pendientes, con aviso, futuros y en orden", () => {
  const ids = avisosTareas(todas, AHORA).map((a) => a.id);
  // hoyTemprano (7 AM) y vencida ya pasaron; semanaTemprano no avisa;
  // hechaAntes está completada; vieja no tiene fecha
  assert.deepEqual(ids, ["hoyTarde", "manana", "semana"]);
});

prueba("avisos: como mucho MAX_AVISOS_TAREAS, los más cercanos", () => {
  const muchas = Array.from({ length: MAX_AVISOS_TAREAS + 5 }, (_, i) =>
    t(`m${i}`, {
      fecha: `2026-12-${String(30 - i).padStart(2, "0")}`,
      hora: "9:00 AM",
      avisar: true,
    }),
  );
  const avisos = avisosTareas(muchas, AHORA);
  assert.equal(avisos.length, MAX_AVISOS_TAREAS);
  assert.equal(avisos[0].id, `m${MAX_AVISOS_TAREAS + 4}`); // la fecha más cercana
  for (let i = 1; i < avisos.length; i++) assert.ok(avisos[i].cuando > avisos[i - 1].cuando);
});

prueba("calendario: pendientes con fecha agrupadas por día y por hora", () => {
  const porFecha = programadasPorFecha(todas);
  assert.deepEqual(Object.keys(porFecha).sort(), [
    "2026-12-01",
    "2026-12-04",
    "2026-12-05",
    "2026-12-11",
  ]);
  assert.deepEqual(porFecha["2026-12-04"].map((x) => x.id), ["hoyTemprano", "hoyTarde"]);
  assert.deepEqual(porFecha["2026-12-11"].map((x) => x.id), ["semanaTemprano", "semana"]);
  // Completadas no (ya salen como actividad del día en que se hicieron)
  assert.equal(porFecha["2026-12-20"], undefined);
});

prueba("limpiar programación: sin fecha no hay hora ni aviso", () => {
  const sinNada = { fecha: null, hora: null, avisar: false, duracion: null };
  assert.deepEqual(limpiarProgramacion({}), sinNada);
  assert.deepEqual(
    limpiarProgramacion({ fecha: null, hora: "3:00 PM", avisar: true, duracion: 30 }),
    sinNada,
  );
  assert.deepEqual(
    limpiarProgramacion({ fecha: "2026-12-10", hora: "3:00 PM", avisar: true }),
    { fecha: "2026-12-10", hora: "3:00 PM", avisar: true, duracion: 60 },
  );
  assert.deepEqual(
    limpiarProgramacion({ fecha: "2026-12-10", hora: "3:00 PM", duracion: 30 }).duracion,
    30,
  );
  // Sin hora no hay duración; y se acota a 5 min – 12 h
  assert.deepEqual(
    limpiarProgramacion({ fecha: "2026-12-10", duracion: 90 }),
    { fecha: "2026-12-10", hora: null, avisar: false, duracion: null },
  );
  assert.equal(limpiarProgramacion({ fecha: "2026-12-10", hora: "1:00 PM", duracion: 2000 }).duracion, 720);
  assert.equal(limpiarProgramacion({ fecha: "2026-12-10", hora: "1:00 PM", duracion: 1 }).duracion, 5);
  assert.throws(() => limpiarProgramacion({ fecha: "10/12/2026" }));
  assert.throws(() => limpiarProgramacion({ fecha: "2026-12-10", hora: "15:00" }));
});

console.log(`\n${ok} pruebas OK`);
