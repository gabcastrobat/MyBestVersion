// Protección de datos (Ley 1581) y seguridad de la sesión: reglas puras y
// rutas del servidor contra una base en memoria (sin red ni Neon).
//   npm run test:legal
import assert from "node:assert/strict";
import { db } from "./legal-falso/db.mjs";
import {
  aceptacionValida,
  autorizacionVigente,
  CLAVES_SENSIBLES,
  esClaveSensible,
  POLITICA_VERSION,
  tokenVigente,
  ultimaPorTipo,
} from "../src/utils/legal.js";

process.env.JWT_SECRET = "s".repeat(48);
const { crearToken } = await import("../src/server/auth.ts");
const { recortarIp } = await import("../src/server/legal.ts");
const legalApi = await import("../app/api/legal+api.ts");
const syncApi = await import("../app/api/sync+api.ts");
const sesionesApi = await import("../app/api/auth/sesiones+api.ts");
const comidaApi = await import("../app/api/comida/analizar+api.ts");

let ok = 0;
async function prueba(nombre, fn) {
  await fn();
  ok++;
  console.log("✓", nombre);
}

// ─── Reglas puras ────────────────────────────────────────────────────────

await prueba("la última decisión de cada tipo es la que vale", () => {
  const u = ultimaPorTipo([
    { tipo: "sensibles", otorgada: true, version: "v1", creado_en: "1" },
    { tipo: "tratamiento", otorgada: true, version: POLITICA_VERSION, creado_en: "2" },
    { tipo: "sensibles", otorgada: false, version: "v1", creado_en: "3" },
    { tipo: "otro", otorgada: true, version: "v1", creado_en: "4" },
  ]);
  assert.equal(u.sensibles.otorgada, false);
  assert.equal(u.tratamiento.otorgada, true);
  assert.equal(u.otro, undefined);
});

await prueba("tratamiento de una política vieja ya no vale; sensibles sí", () => {
  const vieja = { tratamiento: { otorgada: true, version: "2020-01-01" }, sensibles: { otorgada: true, version: "2020-01-01" } };
  assert.equal(autorizacionVigente(vieja, "tratamiento"), false);
  assert.equal(autorizacionVigente(vieja, "sensibles"), true);
  assert.equal(autorizacionVigente({}, "tratamiento"), false);
  assert.equal(autorizacionVigente(null, "sensibles"), false);
});

await prueba("token: deja de valer antes del corte, vale en el mismo segundo", () => {
  const corte = new Date("2026-12-18T10:00:00Z");
  const s = corte.getTime() / 1000;
  assert.equal(tokenVigente(s - 1, corte), false);
  assert.equal(tokenVigente(s, corte), true);
  assert.equal(tokenVigente(s + 5, null, corte.toISOString()), true);
  assert.equal(tokenVigente(s - 1, null, null), true);
  assert.equal(tokenVigente(s + 5, corte, new Date("2026-12-18T11:00:00Z")), false);
});

await prueba("claves sensibles: comida y bitácoras, nada más", () => {
  assert.deepEqual(CLAVES_SENSIBLES, ["comida", "bitacoras"]);
  assert.ok(esClaveSensible("comida") && esClaveSensible("bitacoras"));
  assert.ok(!esClaveSensible("tareas") && !esClaveSensible("gastos"));
});

await prueba("registro: hay que aceptar política y edad con true explícito", () => {
  assert.equal(aceptacionValida({ politica: true, edad: true }), true);
  assert.equal(aceptacionValida({ politica: true, edad: false }), false);
  assert.equal(aceptacionValida({ politica: "true", edad: true }), false);
  assert.equal(aceptacionValida(undefined), false);
});

await prueba("la IP se recorta para mostrarla", () => {
  assert.equal(recortarIp("181.52.33.7"), "181.52.x.x");
  assert.equal(recortarIp("2800:e2:1::5"), "2800:e2:…");
  assert.equal(recortarIp(""), "");
});

// ─── Rutas del servidor ──────────────────────────────────────────────────

const U = { id: "u1", email: "a@b.co", nombre: "A", password_hash: "x", password_cambiado_en: null, sesiones_desde: null };
db.usuario = { ...U };
const token = await crearToken(U);
const pedir = (ruta, { metodo = "GET", cuerpo, tk = token } = {}) =>
  new Request(`https://x.test/api${ruta}`, {
    method: metodo,
    headers: { authorization: `Bearer ${tk}`, "cf-connecting-ip": "181.52.33.7", "content-type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
const leer = async (r) => ({ status: r.status, cuerpo: await r.json(), headers: r.headers });

await prueba("sin autorización no se sincroniza (403 con el tipo que falta)", async () => {
  const r = await leer(await syncApi.GET(pedir("/sync?desde=0")));
  assert.equal(r.status, 403);
  assert.equal(r.cuerpo.autorizacion, "tratamiento");
  const p = await leer(await syncApi.POST(pedir("/sync", { metodo: "POST", cuerpo: { cambios: [{ clave: "tareas", valor: [] }] } })));
  assert.equal(p.status, 403);
});

await prueba("las respuestas llevan cabeceras de seguridad", async () => {
  const r = await legalApi.GET(pedir("/legal"));
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
});

await prueba("tratamiento: exige la edad y no se puede retirar por aquí", async () => {
  let r = await leer(await legalApi.POST(pedir("/legal", { metodo: "POST", cuerpo: { tipo: "tratamiento", otorgada: true } })));
  assert.equal(r.status, 400);
  r = await leer(await legalApi.POST(pedir("/legal", { metodo: "POST", cuerpo: { tipo: "tratamiento", otorgada: false, edad: true } })));
  assert.equal(r.status, 400);
  assert.match(r.cuerpo.error, /borra tu cuenta/);
  r = await leer(await legalApi.POST(pedir("/legal", { metodo: "POST", cuerpo: { tipo: "nada", otorgada: true } })));
  assert.equal(r.status, 400);
  assert.equal(db.autorizaciones.length, 0);
});

await prueba("aceptar tratamiento queda como prueba con versión, IP y evento", async () => {
  const r = await leer(await legalApi.POST(pedir("/legal", { metodo: "POST", cuerpo: { tipo: "tratamiento", otorgada: true, edad: true } })));
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.vigentes.tratamiento, true);
  assert.equal(r.cuerpo.vigentes.sensibles, false);
  const a = db.autorizaciones.at(-1);
  assert.equal(a.version, POLITICA_VERSION);
  assert.equal(a.ip, "181.52.33.7");
  assert.equal(r.cuerpo.eventos[0].tipo, "autorizacion");
  assert.equal(r.cuerpo.eventos[0].red, "181.52.x.x");
});

await prueba("sin sensibles: comida y bitácoras ni se guardan ni se bajan", async () => {
  db.datos.set("comida", { valor: { vieja: true }, version: ++db.version }); // de antes del cambio
  const p = await leer(await syncApi.POST(pedir("/sync", {
    metodo: "POST",
    cuerpo: { cambios: [{ clave: "tareas", valor: [1] }, { clave: "bitacoras", valor: [2] }] },
  })));
  assert.equal(p.status, 200);
  assert.deepEqual(p.cuerpo.omitidas, ["bitacoras"]);
  assert.ok(p.cuerpo.versiones.tareas);
  assert.ok(!db.datos.has("bitacoras"));
  const g = await leer(await syncApi.GET(pedir("/sync?desde=0")));
  assert.deepEqual(g.cuerpo.cambios.map((c) => c.clave), ["tareas"]);
  // El cursor avanza igual hasta lo último leído
  assert.equal(g.cuerpo.version, db.version);
  // Un envío solo con sensibles no rompe nada
  const s = await leer(await syncApi.POST(pedir("/sync", { metodo: "POST", cuerpo: { cambios: [{ clave: "comida", valor: {} }] } })));
  assert.deepEqual(s.cuerpo, { versiones: {}, omitidas: ["comida"] });
});

await prueba("sin sensibles: la IA de comidas responde 403", async () => {
  const r = await leer(await comidaApi.POST(pedir("/comida/analizar", { metodo: "POST", cuerpo: { texto: "arepa" } })));
  assert.equal(r.status, 403);
  assert.equal(r.cuerpo.autorizacion, "sensibles");
});

await prueba("con sensibles se sincronizan; al retirarla se borran de la nube", async () => {
  await legalApi.POST(pedir("/legal", { metodo: "POST", cuerpo: { tipo: "sensibles", otorgada: true } }));
  await syncApi.POST(pedir("/sync", { metodo: "POST", cuerpo: { cambios: [{ clave: "bitacoras", valor: [3] }] } }));
  assert.ok(db.datos.has("bitacoras"));
  const g = await leer(await syncApi.GET(pedir("/sync?desde=0")));
  assert.ok(g.cuerpo.cambios.some((c) => c.clave === "comida"));

  const r = await leer(await legalApi.POST(pedir("/legal", { metodo: "POST", cuerpo: { tipo: "sensibles", otorgada: false } })));
  assert.equal(r.cuerpo.vigentes.sensibles, false);
  assert.ok(!db.datos.has("bitacoras") && !db.datos.has("comida"), "supresión inmediata");
  assert.ok(db.datos.has("tareas"), "lo demás se queda");
  // El historial guarda las dos decisiones de sensibles (prueba)
  assert.deepEqual(db.autorizaciones.filter((a) => a.tipo === "sensibles").map((a) => a.otorgada), [true, false]);
});

await prueba("cerrar las otras sesiones: el token viejo muere, el nuevo sirve", async () => {
  // El token viejo se emitió "antes": se fuerza un segundo de diferencia
  const viejo = await crearToken(U);
  await new Promise((r) => setTimeout(r, 1100));
  const r = await leer(await sesionesApi.POST(pedir("/auth/sesiones", { metodo: "POST", tk: viejo })));
  assert.equal(r.status, 200);
  assert.ok(r.cuerpo.token);
  assert.equal((await legalApi.GET(pedir("/legal", { tk: viejo }))).status, 401);
  assert.equal((await legalApi.GET(pedir("/legal", { tk: r.cuerpo.token }))).status, 200);
  assert.equal(db.eventos.at(-1).tipo, "sesiones_cerradas");
});

console.log(`\n${ok} pruebas de protección de datos OK`);
