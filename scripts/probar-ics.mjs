// Pruebas del lector de calendarios .ics (Google Calendar por link iCal).
//   npm run test:ics
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  agruparPorDia,
  aInstante,
  desplegarLineas,
  ocurrencias,
  parsearIcs,
  podar,
} from "../src/calendario/ics.js";

// Las horas se comparan en hora de Colombia, corra donde corra la prueba
process.env.TZ = "America/Bogota";

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

const ics = (...eventos) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:Prueba", ...eventos.flat(), "END:VCALENDAR"].join("\r\n");
const ev = (...lineas) => ["BEGIN:VEVENT", ...lineas, "END:VEVENT"];
const fechas = (lista) => lista.map((o) => (o.todoElDia ? o.fecha : new Date(o.inicioMs).toISOString()));

prueba("la zona del proceso es Bogotá (las pruebas dependen de eso)", () => {
  assert.equal(new Date(2026, 0, 1).getTimezoneOffset(), 300);
});

prueba("une líneas partidas y desescapa el texto", () => {
  assert.deepEqual(desplegarLineas("SUMMARY:Hola\r\n  mundo\r\nX:1"), ["SUMMARY:Hola mundo", "X:1"]);
  const { nombre, eventos } = parsearIcs(
    ics(ev("UID:a", "SUMMARY:Cena\\, con amigos\\; ya", "LOCATION:Casa\\nPiso 2", "DTSTART:20261212T010000Z", "DTEND:20261212T030000Z")),
  );
  assert.equal(nombre, "Prueba");
  assert.equal(eventos[0].titulo, "Cena, con amigos; ya");
  assert.equal(eventos[0].lugar, "Casa\nPiso 2");
});

prueba("evento en UTC pasa a hora de Colombia (y cruza al día anterior)", () => {
  const { eventos } = parsearIcs(ics(ev("UID:a", "SUMMARY:X", "DTSTART:20261212T010000Z", "DTEND:20261212T030000Z")));
  const occ = ocurrencias(eventos, "2026-12-01", "2026-12-31");
  const dias = agruparPorDia(occ, "2026-12-01", "2026-12-31");
  // 01:00Z = 8:00 p. m. del 11 en Bogotá
  assert.deepEqual(Object.keys(dias), ["2026-12-11"]);
  assert.equal(dias["2026-12-11"][0].inicio, 20 * 60);
  assert.equal(dias["2026-12-11"][0].fin, 22 * 60);
});

prueba("TZID de otra zona se convierte (Madrid 18:00 = 12:00 Bogotá en diciembre)", () => {
  const ms = aInstante("2026-12-15", 18, 0, 0, { tzid: "Europe/Madrid" });
  assert.equal(new Date(ms).toISOString(), "2026-12-15T17:00:00.000Z");
  // En verano Madrid es UTC+2
  const ms2 = aInstante("2026-07-15", 18, 0, 0, { tzid: "Europe/Madrid" });
  assert.equal(new Date(ms2).toISOString(), "2026-07-15T16:00:00.000Z");
});

prueba("zona desconocida o flotante: se toma la hora tal cual", () => {
  const { eventos } = parsearIcs(
    ics(ev("UID:a", "SUMMARY:X", "DTSTART;TZID=SA Pacific Standard Time:20261215T090000", "DURATION:PT1H30M")),
  );
  const dias = agruparPorDia(ocurrencias(eventos, "2026-12-01", "2026-12-31"), "2026-12-01", "2026-12-31");
  assert.deepEqual(dias["2026-12-15"].map((e) => [e.inicio, e.fin]), [[9 * 60, 10 * 60 + 30]]);
});

prueba("todo el día: DTEND es exclusivo y uno de 3 días sale en los 3", () => {
  const { eventos } = parsearIcs(
    ics(
      ev("UID:a", "SUMMARY:Cumple", "DTSTART;VALUE=DATE:20261220", "DTEND;VALUE=DATE:20261221"),
      ev("UID:b", "SUMMARY:Viaje", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227"),
    ),
  );
  const dias = agruparPorDia(ocurrencias(eventos, "2026-12-01", "2027-01-01"), "2026-12-01", "2027-01-01");
  assert.deepEqual(Object.keys(dias).sort(), ["2026-12-20", "2026-12-24", "2026-12-25", "2026-12-26"]);
  assert.equal(dias["2026-12-25"][0].inicio, null);
  // Uno que empezó antes de la ventana igual se ve en los días que sí toca
  const desdeElMedio = agruparPorDia(ocurrencias(eventos, "2026-12-25", "2027-01-01"), "2026-12-25", "2027-01-01");
  assert.deepEqual(Object.keys(desdeElMedio).sort(), ["2026-12-25", "2026-12-26"]);
});

prueba("evento que pasa la medianoche se parte en dos días", () => {
  const { eventos } = parsearIcs(
    ics(ev("UID:a", "SUMMARY:Rumba", "DTSTART;TZID=America/Bogota:20261231T220000", "DTEND;TZID=America/Bogota:20270101T020000")),
  );
  const dias = agruparPorDia(ocurrencias(eventos, "2026-12-01", "2027-02-01"), "2026-12-01", "2027-02-01");
  assert.deepEqual(dias["2026-12-31"].map((e) => [e.inicio, e.fin]), [[22 * 60, 24 * 60]]);
  assert.deepEqual(dias["2027-01-01"].map((e) => [e.inicio, e.fin]), [[0, 2 * 60]]);
});

prueba("semanal con BYDAY, UNTIL y EXDATE", () => {
  const { eventos } = parsearIcs(
    ics(
      ev(
        "UID:gym",
        "SUMMARY:Gym",
        "DTSTART;TZID=America/Bogota:20261130T060000",
        "DTEND;TZID=America/Bogota:20261130T070000",
        "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20261211T235959Z",
        "EXDATE;TZID=America/Bogota:20261202T060000",
      ),
    ),
  );
  const occ = ocurrencias(eventos, "2026-11-01", "2027-01-01");
  assert.deepEqual(
    occ.map((o) => new Date(o.inicioMs).toISOString().slice(0, 10)),
    ["2026-11-30", "2026-12-04", "2026-12-07", "2026-12-09", "2026-12-11"],
  );
});

prueba("COUNT e INTERVAL: cada 2 semanas, 3 veces", () => {
  const { eventos } = parsearIcs(
    ics(ev("UID:a", "SUMMARY:X", "DTSTART;VALUE=DATE:20261201", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3")),
  );
  assert.deepEqual(fechas(ocurrencias(eventos, "2026-11-01", "2027-03-01")), ["2026-12-01", "2026-12-15", "2026-12-29"]);
  // La cuenta corre desde el inicio aunque la ventana empiece después
  assert.deepEqual(fechas(ocurrencias(eventos, "2026-12-10", "2027-03-01")), ["2026-12-15", "2026-12-29"]);
});

prueba("mensual: el 31 se salta los meses cortos; BYDAY=-1FR = último viernes", () => {
  const { eventos } = parsearIcs(
    ics(
      ev("UID:a", "SUMMARY:A", "DTSTART;VALUE=DATE:20270131", "RRULE:FREQ=MONTHLY;COUNT=3"),
      ev("UID:b", "SUMMARY:B", "DTSTART;VALUE=DATE:20270101", "RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=2"),
      ev("UID:c", "SUMMARY:C", "DTSTART;VALUE=DATE:20270105", "RRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=2"),
    ),
  );
  const occ = ocurrencias(eventos, "2027-01-01", "2027-12-31");
  const de = (uid) => fechas(occ.filter((o) => o.uid === uid));
  assert.deepEqual(de("a"), ["2027-01-31", "2027-03-31", "2027-05-31"]);
  assert.deepEqual(de("b"), ["2027-01-29", "2027-02-26"]);
  assert.deepEqual(de("c"), ["2027-01-05", "2027-02-02"]);
});

prueba("anual (cumpleaños) y diario cada 3 días", () => {
  const { eventos } = parsearIcs(
    ics(
      ev("UID:a", "SUMMARY:Cumple", "DTSTART;VALUE=DATE:20000315", "DTEND;VALUE=DATE:20000316", "RRULE:FREQ=YEARLY"),
      ev("UID:b", "SUMMARY:Riego", "DTSTART;TZID=America/Bogota:20261201T070000", "DTEND;TZID=America/Bogota:20261201T071500", "RRULE:FREQ=DAILY;INTERVAL=3;COUNT=4"),
    ),
  );
  const occ = ocurrencias(eventos, "2026-12-01", "2027-12-31");
  assert.deepEqual(fechas(occ.filter((o) => o.uid === "a")), ["2027-03-15"]);
  assert.deepEqual(
    occ.filter((o) => o.uid === "b").map((o) => new Date(o.inicioMs).toISOString()),
    ["2026-12-01T12:00:00.000Z", "2026-12-04T12:00:00.000Z", "2026-12-07T12:00:00.000Z", "2026-12-10T12:00:00.000Z"],
  );
});

prueba("RECURRENCE-ID reemplaza una ocurrencia y CANCELLED la quita", () => {
  const { eventos } = parsearIcs(
    ics(
      ev("UID:r", "SUMMARY:Clase", "DTSTART;TZID=America/Bogota:20261207T130000", "DTEND;TZID=America/Bogota:20261207T150000", "RRULE:FREQ=WEEKLY;COUNT=3"),
      ev("UID:r", "RECURRENCE-ID;TZID=America/Bogota:20261214T130000", "SUMMARY:Clase (movida)", "DTSTART;TZID=America/Bogota:20261215T100000", "DTEND;TZID=America/Bogota:20261215T120000"),
      ev("UID:x", "SUMMARY:Cancelada", "STATUS:CANCELLED", "DTSTART:20261210T150000Z", "DTEND:20261210T160000Z"),
      ["BEGIN:VEVENT", "UID:al", "SUMMARY:Con alarma", "DTSTART:20261211T150000Z", "BEGIN:VALARM", "SUMMARY:No soy el título", "END:VALARM", "END:VEVENT"],
    ),
  );
  const dias = agruparPorDia(ocurrencias(eventos, "2026-12-01", "2027-01-01"), "2026-12-01", "2027-01-01");
  const titulos = Object.fromEntries(Object.entries(dias).map(([f, l]) => [f, l.map((e) => e.titulo)]));
  assert.deepEqual(titulos, {
    "2026-12-07": ["Clase"],
    "2026-12-15": ["Clase (movida)"],
    "2026-12-21": ["Clase"],
    "2026-12-11": ["Con alarma"],
  });
});

// Horario real de un semestre, con nombres y salones cambiados (fixtures/)
prueba("horario de ejemplo: 8 clases semanales hasta el 13 de nov", () => {
  const texto = readFileSync(new URL("./fixtures/horario-ejemplo.ics", import.meta.url), "utf8");
  const { eventos } = parsearIcs(texto);
  assert.equal(eventos.length, 8);
  const dias = agruparPorDia(ocurrencias(eventos, "2026-07-01", "2026-12-31"), "2026-07-01", "2026-12-31");
  const lunes = dias["2026-07-27"].find((e) => e.titulo.startsWith("Probabilidad"));
  assert.equal(lunes.inicio, 13 * 60);
  assert.equal(lunes.fin, 16 * 60);
  assert.equal(lunes.lugar, "Aula 604");
  assert.ok(dias["2026-11-09"], "el lunes 9 de nov todavía hay clase");
  assert.ok(!dias["2026-11-16"], "el 16 de nov ya no");
});

prueba("podar quita lo viejo y deja las repeticiones vigentes", () => {
  const { eventos } = parsearIcs(
    ics(
      ev("UID:viejo", "SUMMARY:V", "DTSTART:20250101T150000Z", "DTEND:20250101T160000Z"),
      ev("UID:nuevo", "SUMMARY:N", "DTSTART:20261220T150000Z", "DTEND:20261220T160000Z"),
      ev("UID:rep", "SUMMARY:R", "DTSTART;VALUE=DATE:20200101", "RRULE:FREQ=YEARLY"),
      ev("UID:repfin", "SUMMARY:RF", "DTSTART;VALUE=DATE:20200101", "RRULE:FREQ=DAILY;UNTIL=20200201"),
    ),
  );
  assert.deepEqual(podar(eventos, "2026-09-01").map((e) => e.uid), ["nuevo", "rep"]);
  // Lo podado se puede guardar como JSON y sigue sirviendo
  const vuelta = JSON.parse(JSON.stringify(podar(eventos, "2026-09-01")));
  assert.deepEqual(fechas(ocurrencias(vuelta, "2027-01-01", "2027-01-05")), ["2027-01-01"]);
});

prueba("repetición vieja sin fin (diaria desde 2010) igual llega a hoy", () => {
  const { eventos } = parsearIcs(
    ics(
      ev("UID:d", "SUMMARY:Pastilla", "DTSTART;TZID=America/Bogota:20100105T080000", "DTEND;TZID=America/Bogota:20100105T081000", "RRULE:FREQ=DAILY"),
      ev("UID:w", "SUMMARY:Fútbol", "DTSTART;TZID=America/Bogota:20100106T190000", "DTEND;TZID=America/Bogota:20100106T200000", "RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=WE"),
      ev("UID:m", "SUMMARY:Pago", "DTSTART;VALUE=DATE:20100115", "RRULE:FREQ=MONTHLY"),
    ),
  );
  const dias = agruparPorDia(ocurrencias(eventos, "2026-12-01", "2027-01-01"), "2026-12-01", "2027-01-01");
  const de = (t) => Object.keys(dias).filter((f) => dias[f].some((e) => e.titulo === t)).sort();
  assert.equal(de("Pastilla").length, 31);
  // 2010-01-06 + 14 días * k cae en los miércoles 2, 16 y 30 de dic de 2026
  assert.deepEqual(de("Fútbol"), ["2026-12-02", "2026-12-16", "2026-12-30"]);
  assert.deepEqual(de("Pago"), ["2026-12-15"]);
});

prueba("texto que no es calendario: cero eventos, sin romperse", () => {
  assert.deepEqual(parsearIcs("<html>Inicia sesión</html>").eventos, []);
  assert.deepEqual(parsearIcs("").eventos, []);
});

console.log(`\n${ok} pruebas OK`);
