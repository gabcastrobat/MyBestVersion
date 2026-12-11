import assert from "node:assert/strict";
// Tareas → Google Calendar: el ejecutor (googleCalendar.ts) contra un Google
// y una base de datos falsos.   npm run test:google
import { db } from "./google-falso/db.mjs";
process.env.JWT_SECRET = "s".repeat(48);
process.env.GOOGLE_OAUTH_CLIENT_ID = "cliente.apps.googleusercontent.com";
process.env.GOOGLE_OAUTH_CLIENT_SECRET = "secreto";
const gc = await import("../src/server/googleCalendar.ts");

// Google falso
const google = { calendarios: new Map(), eventos: new Map(), n: 0, llamadas: [], revocado: null, refreshMalo: false };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url); const metodo = init.method ?? "GET";
  google.llamadas.push(`${metodo} ${u.replace(/^https:\/\/[^/]+/, "")}`);
  const json = (status, cuerpo) => new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status });
  if (u === "https://oauth2.googleapis.com/token") {
    const p = new URLSearchParams(String(init.body));
    assert.equal(p.get("client_secret"), "secreto");
    if (p.get("grant_type") === "authorization_code") {
      const idt = ["e30", Buffer.from(JSON.stringify({ email: "gabo@gmail.com" })).toString("base64url"), "x"].join(".");
      return json(200, { access_token: "AT", refresh_token: "RT-123", id_token: idt, scope: "openid email https://www.googleapis.com/auth/calendar.app.created" });
    }
    if (google.refreshMalo) return json(400, { error: "invalid_grant" });
    assert.equal(p.get("refresh_token"), "RT-123");
    return json(200, { access_token: "AT" });
  }
  if (u === "https://oauth2.googleapis.com/revoke") { google.revocado = new URLSearchParams(String(init.body)).get("token"); return json(200, {}); }
  const m = u.match(/calendar\/v3\/calendars(?:\/([^/]+))?(?:\/events(?:\/([^/]+))?)?$/);
  assert.ok(m, u);
  const cal = m[1] && decodeURIComponent(m[1]); const ev = m[2] && decodeURIComponent(m[2]);
  const cuerpo = init.body ? JSON.parse(init.body) : null;
  if (!u.includes("/events")) {
    if (metodo === "POST") { const id = `cal${++google.n}@group`; google.calendarios.set(id, cuerpo); return json(200, { id }); }
    return google.calendarios.has(cal) ? json(200, { id: cal }) : json(404, {});
  }
  if (!google.calendarios.has(cal)) return json(404, {});
  if (metodo === "POST") { const id = `ev${++google.n}`; google.eventos.set(id, cuerpo); return json(200, { id }); }
  if (metodo === "PUT") { if (!google.eventos.has(ev)) return json(404, {}); google.eventos.set(ev, cuerpo); return json(200, { id: ev }); }
  if (metodo === "DELETE") { if (!google.eventos.has(ev)) return json(410, {}); google.eventos.delete(ev); return new Response(null, { status: 204 }); }
  throw new Error("no esperado " + metodo + u);
};
const resumen = () => [...google.eventos.values()].map((e) => e.summary).sort();
const U = "usuario-1";
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
const dia = (n) => { const d = new Date(hoy + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// 0) Sin conexión: responde rápido
assert.deepEqual((await gc.sincronizarTareas(U)).conectado, false);

// 1) URL de conexión y state
const url = new URL(await gc.urlConexion(U, "America/Bogota", "https://mybestversion.expo.app/api/google/callback"));
assert.equal(url.searchParams.get("access_type"), "offline");
assert.match(url.searchParams.get("scope"), /calendar\.app\.created/);
assert.deepEqual(await gc.leerState(url.searchParams.get("state")), { usuarioId: U, zona: "America/Bogota" });

// 2) Callback: canjear, guardar (cifrado), crear calendario
db.tareas = [
  { id: "t1", nombre: "Entregar informe", prioridad: "Alta", fecha: dia(1), hora: "3:00 PM", completada: false },
  { id: "t2", nombre: "Pagar luz", prioridad: "Media", fecha: dia(2), completada: false },
  { id: "t3", nombre: "Sin fecha", prioridad: "Baja", completada: false },
];
const tokens = await gc.canjearCodigo("CODE", "https://x/api/google/callback");
assert.equal(tokens.email, "gabo@gmail.com");
await gc.guardarConexion(U, "America/Bogota", tokens);
assert.ok(!db.conexion.refresh_cifrado.includes("RT-123"), "el token NO se guarda en claro");
assert.equal(google.calendarios.size, 1);
let r = await gc.sincronizarTareas(U);
assert.deepEqual([r.creados, r.actualizados, r.borrados, r.error], [2, 0, 0, undefined]);
assert.deepEqual(resumen(), ["Entregar informe", "Pagar luz"]);

// 3) Sin cambios → no toca eventos
google.llamadas = [];
r = await gc.sincronizarTareas(U);
assert.equal(google.llamadas.filter((l) => l.includes("/events")).length, 0);

// 4) Completar, editar, borrar una pendiente, quitar fecha
db.tareas = [
  { ...db.tareas[0], completada: true },
  { id: "t4", nombre: "Nueva", fecha: dia(3), hora: "9:00 AM", completada: false },
];
r = await gc.sincronizarTareas(U);
assert.deepEqual([r.creados, r.actualizados, r.borrados], [1, 1, 1]);
assert.deepEqual(resumen(), ["Nueva", "✓ Entregar informe"]);

// 5) La app limpia las completadas: el ✓ se queda en Google
db.tareas = [db.tareas[1]];
r = await gc.sincronizarTareas(U);
assert.equal(r.borrados, 0);
assert.deepEqual(resumen(), ["Nueva", "✓ Entregar informe"]);
assert.equal(db.eventos.has("t1"), false);

// 6) Borraron el evento a mano en Google y luego se edita la tarea → se recrea
const idNueva = db.eventos.get("t4").evento_id;
google.eventos.delete(idNueva);
db.tareas = [{ ...db.tareas[0], nombre: "Nueva editada" }];
r = await gc.sincronizarTareas(U);
assert.equal(r.actualizados, 1);
assert.ok(resumen().includes("Nueva editada"));

// 7) Borraron el calendario entero → se crea otro y se vuelve a llenar
google.calendarios.clear(); google.eventos.clear();
r = await gc.sincronizarTareas(U);
assert.equal(r.creados, 1);
assert.equal(google.calendarios.size, 1);

// 8) Candado: dos a la vez → la segunda dice ocupado
db.conexion.lock = true;
r = await gc.sincronizarTareas(U);
assert.equal(r.ocupado, true);
db.conexion.lock = false;

// 9) Permiso retirado en Google → error claro y guardado, candado liberado
google.refreshMalo = true;
r = await gc.sincronizarTareas(U);
assert.match(r.error, /Vuelve a conectar/);
assert.match(db.conexion.ultimo_error, /Vuelve a conectar/);
assert.equal(db.conexion.lock, false);
google.refreshMalo = false;

// 10) Desconectar revoca y borra
await gc.borrarConexion(U);
assert.equal(google.revocado, "RT-123");
assert.equal(db.conexion, null);
assert.equal(db.eventos.size, 0);
console.log("✓ servidor: 10 escenarios (crear, sin cambios, completar, limpiar, recrear, calendario borrado, candado, permiso retirado, desconectar)");
