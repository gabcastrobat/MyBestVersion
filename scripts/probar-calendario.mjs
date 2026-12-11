// Pruebas de los eventos del calendario (JS puro).
//   node scripts/probar-calendario.mjs
import assert from "node:assert/strict";
import {
  agenda,
  distribuir,
  eventosDelDia,
  minutosAHora,
  proximosEventos,
} from "../src/calendario/eventos.js";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

const HOY = "2026-12-04"; // viernes
const MANANA = "2026-12-05"; // sábado
const AYER = "2026-12-03"; // jueves

const datos = {
  tareas: [
    { id: "t1", nombre: "Entregar informe", prioridad: "Alta", completada: false, fecha: HOY, hora: "3:00 PM", duracion: 90, avisar: true },
    { id: "t2", nombre: "Pagar luz", prioridad: "Media", completada: false, fecha: HOY, hora: null },
    { id: "t3", nombre: "Vieja", prioridad: "Baja", completada: false, fecha: AYER, hora: "9:00 AM" },
    { id: "t4", nombre: "Sin fecha", prioridad: "Media", completada: false },
    { id: "t5", nombre: "Sin duración", prioridad: "Media", completada: false, fecha: MANANA, hora: "10:00 AM" },
  ],
  plan: {
    habitos: [
      // diario, con hora
      { id: "h1", nombre: "Leer", hora: "9:00 PM", estado: "activo", metaSemanal: 7, diasProgramados: null, dias: { [AYER]: "completo" } },
      // solo lunes y viernes
      { id: "h2", nombre: "Gym", hora: "6:00 AM", estado: "activo", metaSemanal: 2, diasProgramados: [1, 5], dias: {} },
      // sin hora → no va a la grilla
      { id: "h3", nombre: "Agua", hora: null, estado: "activo", metaSemanal: 7, diasProgramados: null, dias: {} },
      // automático → ya no se muestra
      { id: "h4", nombre: "Viejo", hora: "8:00 AM", estado: "automatico", metaSemanal: 7, diasProgramados: null, dias: {} },
    ],
  },
  miDia: {
    rutina: [{ id: "m1", nombre: "Tender la cama", hora: "7:00 AM" }],
    extras: { [MANANA]: [{ id: "m2", nombre: "Llamar a mamá", hora: "11:00 AM" }] },
    hechos: {},
  },
};

const ids = (evs) => evs.map((e) => e.id);

prueba("hoy: tareas, hábitos que tocan y Mi día; todo el día primero", () => {
  const evs = eventosDelDia(datos, HOY, HOY);
  assert.deepEqual(ids(evs), [
    "tarea:t2", // todo el día
    "habito:h2", // 6 AM (viernes toca)
    "midia:m1", // 7 AM
    "tarea:t1", // 3 PM
    "habito:h1", // 9 PM
  ]);
  const t1 = evs.find((e) => e.id === "tarea:t1");
  assert.equal(t1.inicio, 15 * 60);
  assert.equal(t1.fin, 16 * 60 + 30); // 90 min
  assert.equal(evs[0].inicio, null);
});

prueba("mañana: el hábito de lunes/viernes no toca, el extra de Mi día sí", () => {
  const evs = eventosDelDia(datos, MANANA, HOY);
  assert.deepEqual(ids(evs), ["midia:m1", "tarea:t5", "midia:m2", "habito:h1"]);
  // Sin duración guardada → 1 hora
  const t5 = evs.find((e) => e.id === "tarea:t5");
  assert.equal(t5.fin - t5.inicio, 60);
});

prueba("pasado: solo lo hecho de hábitos y Mi día; tareas vencidas se marcan", () => {
  const evs = eventosDelDia(datos, AYER, HOY);
  assert.deepEqual(ids(evs), ["tarea:t3", "habito:h1"]);
  assert.equal(evs[0].vencida, true);
  assert.equal(evs[1].hecho, true);
});

prueba("acomodo: lo que no se cruza ocupa todo el ancho", () => {
  const evs = distribuir([
    { id: "a", inicio: 60, fin: 120 },
    { id: "b", inicio: 120, fin: 180 },
  ]);
  assert.deepEqual(evs.map((e) => [e.id, e.col, e.cols]), [["a", 0, 1], ["b", 0, 1]]);
});

prueba("acomodo: lo que se cruza se reparte en columnas", () => {
  const evs = distribuir([
    { id: "a", inicio: 60, fin: 180 }, // 1:00 – 3:00
    { id: "b", inicio: 90, fin: 120 }, // 1:30 – 2:00 (choca con a)
    { id: "c", inicio: 120, fin: 150 }, // 2:00 – 2:30 (choca con a, no con b)
    { id: "d", inicio: 300, fin: 360 }, // aparte
    { id: "x", inicio: null, fin: null }, // todo el día: fuera de la grilla
  ]);
  const por = Object.fromEntries(evs.map((e) => [e.id, [e.col, e.cols]]));
  assert.deepEqual(por, { a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] });
});

prueba("acomodo: bloques cortos seguidos no se tapan (alto mínimo)", () => {
  const evs = distribuir([
    { id: "a", inicio: 420, fin: 435 }, // 7:00 – 7:15, se dibuja hasta 7:30
    { id: "b", inicio: 435, fin: 450 }, // 7:15
  ]);
  assert.deepEqual(evs.map((e) => [e.id, e.col, e.cols]), [["a", 0, 2], ["b", 1, 2]]);
});

prueba("agenda: un día por fecha, desde la que se pide", () => {
  const dias = agenda(datos, HOY, 3, HOY);
  assert.deepEqual(dias.map((d) => d.fecha), [HOY, MANANA, "2026-12-06"]);
  assert.equal(dias[0].eventos.length, 5);
});

prueba("Google Calendar: los eventos externos entran con su color y calendario", () => {
  const externos = {
    [HOY]: [
      { uid: "u1", titulo: "Clase", lugar: "Aula 604", inicio: 13 * 60, fin: 16 * 60, calId: "g1", color: "#4F8EF7", calNombre: "Clases" },
      { uid: "u2", titulo: "Festivo", lugar: null, inicio: null, fin: null, calId: "g1", color: "#4F8EF7", calNombre: "Clases" },
    ],
  };
  const evs = eventosDelDia({ ...datos, externos }, HOY, HOY);
  const clase = evs.find((e) => e.titulo === "Clase");
  assert.equal(clase.tipo, "externo");
  assert.equal(clase.color, "#4F8EF7");
  assert.equal(clase.calNombre, "Clases");
  assert.equal(clase.lugar, "Aula 604");
  assert.equal(clase.hecho, false);
  // Los de todo el día van arriba, con los demás
  assert.equal(evs.findIndex((e) => e.titulo === "Festivo") < evs.findIndex((e) => e.titulo === "Clase"), true);
  // Ids distintos aunque el mismo evento se repita otro día
  assert.notEqual(clase.id, eventosDelDia({ externos: { [MANANA]: externos[HOY] } }, MANANA, HOY)[1].id);
  // Sin externos, nada cambia
  assert.equal(eventosDelDia({ ...datos, externos: {} }, HOY, HOY).length, eventosDelDia(datos, HOY, HOY).length);
});

prueba("Hoy: próximos eventos de Google (en curso, terminados y mañana)", () => {
  const ev = (titulo, inicio, fin) => ({ uid: titulo, titulo, inicio, fin, calId: "g", color: "#4F8EF7", calNombre: "G" });
  const porDia = {
    [HOY]: [ev("Tarde", 15 * 60, 16 * 60), ev("Mañanero", 7 * 60, 8 * 60), ev("Ahora", 9 * 60, 11 * 60), ev("Festivo", null, null), ev("Noche", 20 * 60, 21 * 60)],
    [MANANA]: [ev("Gym", 6 * 60, 7 * 60), ev("Cumple", null, null)],
  };
  const r = proximosEventos(porDia, HOY, 10 * 60);
  // El de las 7 ya terminó; máximo 3, los de todo el día primero
  assert.deepEqual(r.hoy.map((e) => e.titulo), ["Festivo", "Ahora", "Tarde"]);
  assert.equal(r.hoy[1].enCurso, true);
  assert.equal(r.hoy[2].enCurso, false);
  assert.equal(r.manana, null);
  // De noche ya no queda nada de hoy (el festivo sí sigue: es de todo el día)
  assert.deepEqual(proximosEventos({ [HOY]: porDia[HOY].filter((e) => e.inicio !== null), [MANANA]: porDia[MANANA] }, HOY, 22 * 60).manana.titulo, "Cumple");
  assert.deepEqual(proximosEventos({}, HOY, 0), { hoy: [], manana: null });
});

prueba("minutos → hora", () => {
  assert.equal(minutosAHora(0), "12:00 AM");
  assert.equal(minutosAHora(90), "1:30 AM");
  assert.equal(minutosAHora(12 * 60), "12:00 PM");
  assert.equal(minutosAHora(19 * 60 + 5), "7:05 PM");
});

console.log(`\n${ok} pruebas OK`);
