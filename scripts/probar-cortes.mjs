import assert from "node:assert/strict";
// Probador de cortes: rutas /api/cortes/* contra un Gemini y una base falsos.
//   npm run test:cortes
import { db } from "./cortes-falso/db.mjs";
process.env.JWT_SECRET = "s".repeat(48);
process.env.GEMINI_API_KEY = "clave-falsa";
const { crearToken } = await import("../src/server/auth.ts");
const { POST: analizar } = await import("../app/api/cortes/analizar+api.ts");
const { POST: probar } = await import("../app/api/cortes/probar+api.ts");
const { LIMITE_DIARIO_IA, LIMITE_DIARIO_IMAGENES } = await import("../src/server/usoIa.ts");

// Gemini falso: guarda cada llamada y responde lo que diga `gemini.respuesta`
const gemini = { llamadas: [], respuesta: null };
globalThis.fetch = async (url, init = {}) => {
  gemini.llamadas.push({ url: String(url), cuerpo: JSON.parse(init.body), clave: init.headers["x-goog-api-key"] });
  const [status, cuerpo] = gemini.respuesta;
  return new Response(JSON.stringify(cuerpo), { status });
};
const textoJson = (obj) => [200, { candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }];

db.usuario = { id: "u1", email: "a@b.co", nombre: "A", password_hash: null, password_cambiado_en: null };
const token = await crearToken({ id: "u1", email: "a@b.co" });
const pedir = (handler, cuerpo, conToken = true) =>
  handler(new Request("http://x/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(conToken ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(cuerpo),
  }));
const FOTO = Buffer.from("selfie-falsa").toString("base64");

let ok = 0;
async function prueba(nombre, fn) {
  gemini.llamadas = [];
  await fn();
  ok++;
  console.log("✓", nombre);
}

await prueba("sin sesión → 401 y no llama a Gemini", async () => {
  const r = await pedir(analizar, { imagen: FOTO }, false);
  assert.equal(r.status, 401);
  assert.equal(gemini.llamadas.length, 0);
});

await prueba("foto inválida → 413", async () => {
  const r = await pedir(analizar, { imagen: "no es base64 !!" });
  assert.equal(r.status, 413);
});

await prueba("analizar: limpia la respuesta, manda la foto y cuenta el uso", async () => {
  gemini.respuesta = textoJson({
    esRostro: true, problemaFoto: "", forma: "redondo", explicacionForma: "Ancho y largo parecidos",
    rasgos: ["Pómulos llenos", "Mandíbula suave", "x", "y", "sobra"],
    cabello: "Liso, corto, abundante",
    recomendados: [
      { nombre: "Pompadour", porque: "Da altura", detalle: "Lados cortos, arriba 8 cm hacia atrás" },
      { nombre: "", porque: "sin nombre: se descarta", detalle: "" },
      ...Array.from({ length: 8 }, (_, i) => ({ nombre: `Corte ${i}`, porque: "p", detalle: "d" })),
    ],
    evitar: [{ nombre: "Bowl cut", porque: "Redondea más" }],
    consejo: "Usa cera mate", inventado: "se ignora",
  });
  const antes = db.usos;
  const r = await pedir(analizar, { imagen: `data:image/jpeg;base64,${FOTO}`, preferencia: "corto" });
  assert.equal(r.status, 200);
  const a = await r.json();
  assert.equal(a.esRostro, true);
  assert.equal(a.forma, "redondo");
  assert.equal(a.rasgos.length, 4);
  assert.equal(a.recomendados.length, 5, "máx 6 y sin los vacíos");
  assert.equal(a.recomendados[0].detalle, "Lados cortos, arriba 8 cm hacia atrás");
  assert.equal(a.inventado, undefined);
  assert.equal(db.usos, antes + 1);
  const { url, cuerpo, clave } = gemini.llamadas[0];
  assert.match(url, /:generateContent$/);
  assert.equal(clave, "clave-falsa");
  const partes = cuerpo.contents[0].parts;
  assert.equal(partes[0].inline_data.data, FOTO, "sin el prefijo data:");
  assert.match(partes[1].text, /CORTOS/);
  assert.equal(cuerpo.generationConfig.responseMimeType, "application/json");
});

await prueba("analizar: sin cara → esRostro false con el motivo, forma inválida → null", async () => {
  gemini.respuesta = textoJson({ esRostro: false, problemaFoto: "Hay dos personas", forma: "estrella", rasgos: [], cabello: "", recomendados: [], evitar: [], consejo: "" });
  const a = await (await pedir(analizar, { imagen: FOTO })).json();
  assert.equal(a.esRostro, false);
  assert.equal(a.problemaFoto, "Hay dos personas");
  assert.equal(a.forma, null);
});

await prueba("analizar: si Gemini falla, el uso se devuelve", async () => {
  gemini.respuesta = [500, { error: { message: "se cayó" } }];
  const antes = db.usos;
  const r = await pedir(analizar, { imagen: FOTO });
  assert.equal(r.status, 502);
  assert.equal(db.usos, antes, "no se cobra el intento fallido");
});

await prueba("tope diario: 5 pedidos a la vez con 1 cupo → pasa 1 solo", async () => {
  gemini.respuesta = textoJson({ esRostro: true, problemaFoto: "", forma: "ovalado", rasgos: [], cabello: "", recomendados: [], evitar: [], consejo: "" });
  db.usos = LIMITE_DIARIO_IA - 1;
  const estados = (await Promise.all(Array.from({ length: 5 }, () => pedir(analizar, { imagen: FOTO })))).map((r) => r.status);
  assert.deepEqual(estados.sort(), [200, 429, 429, 429, 429]);
  assert.equal(db.usos, LIMITE_DIARIO_IA);
  assert.equal(gemini.llamadas.length, 1, "solo el que reservó llama a Gemini");
  db.usos = 0;
});

await prueba("probar: apagado por defecto → 503 sin llamar a Gemini ni cobrar", async () => {
  const antes = db.imagenes;
  const r = await pedir(probar, { imagen: FOTO, corte: "Bob" });
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /apagado/);
  assert.equal(gemini.llamadas.length, 0);
  assert.equal(db.imagenes, antes);
});

// De aquí en adelante, con el probador prendido (facturación activa)
process.env.CORTES_FOTOS_IA = "1";

await prueba("probar: sin corte → 400", async () => {
  const r = await pedir(probar, { imagen: FOTO, corte: "   " });
  assert.equal(r.status, 400);
  assert.equal(gemini.llamadas.length, 0);
});

await prueba("probar: llama al modelo de imágenes y devuelve la foto", async () => {
  gemini.respuesta = [200, { candidates: [{ content: { parts: [
    { text: "Aquí está" },
    { inlineData: { mimeType: "image/png", data: "UE5HZmFsc2E=" } },
  ] } }] }];
  db.imagenes = 0;
  const r = await pedir(probar, { imagen: FOTO, corte: "Mullet\nmoderno", detalle: "Atrás largo" });
  assert.equal(r.status, 200);
  const p = await r.json();
  assert.deepEqual(p, { imagen: "UE5HZmFsc2E=", mime: "image/png", restantes: LIMITE_DIARIO_IMAGENES - 1 });
  assert.equal(db.imagenes, 1);
  const { url, cuerpo } = gemini.llamadas[0];
  assert.match(url, /gemini-3\.1-flash-image:generateContent$/);
  assert.deepEqual(cuerpo.generationConfig.responseModalities, ["TEXT", "IMAGE"]);
  const instruccion = cuerpo.contents[0].parts[1].text;
  assert.match(instruccion, /"Mullet moderno"/, "sin saltos de línea dentro de la cita");
  assert.match(instruccion, /Atrás largo/);
  assert.match(instruccion, /identity/);
});

await prueba("probar: GEMINI_IMAGE_MODEL cambia el modelo", async () => {
  process.env.GEMINI_IMAGE_MODEL = "gemini-3.1-flash-lite-image";
  await pedir(probar, { imagen: FOTO, corte: "Bob" });
  assert.match(gemini.llamadas[0].url, /gemini-3\.1-flash-lite-image:/);
  delete process.env.GEMINI_IMAGE_MODEL;
});

await prueba("probar: bloqueada por seguridad → 422 y no se cobra", async () => {
  gemini.respuesta = [200, { candidates: [{ finishReason: "IMAGE_SAFETY", content: { parts: [] } }] }];
  const antes = db.imagenes;
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /otra/);
  assert.equal(db.imagenes, antes);
});

await prueba("probar: modelo que no existe → mensaje que nombra GEMINI_IMAGE_MODEL", async () => {
  gemini.respuesta = [404, { error: { message: "not found" } }];
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /GEMINI_IMAGE_MODEL/);
});

// Cuerpos 429 con la forma que manda Gemini (RESOURCE_EXHAUSTED + QuotaFailure + RetryInfo)
const cuota = (mensaje, quotaId, retryDelay) => [429, { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: mensaje, details: [
  { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId }] },
  ...(retryDelay ? [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay }] : []),
] } }];

await prueba("probar: modelo sin cuota gratis (limit: 0) → 503 que pide facturación y no se cobra", async () => {
  gemini.respuesta = cuota("Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: gemini-3.1-flash-image",
    "GenerateRequestsPerDayPerProjectPerModel-FreeTier");
  const antes = db.imagenes;
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 503);
  const { error } = await r.json();
  assert.match(error, /facturación/);
  assert.match(error, /GEMINI_IMAGE_MODEL/);
  assert.equal(db.imagenes, antes);
});

await prueba("probar: cuota diaria agotada → 429 que dice mañana", async () => {
  gemini.respuesta = cuota("Quota exceeded for metric: generate_content_free_tier_requests, limit: 100",
    "GenerateRequestsPerDayPerProjectPerModel-FreeTier");
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /mañana/);
});

await prueba("probar: límite por minuto → 429 con los segundos de retryDelay", async () => {
  gemini.respuesta = cuota("Quota exceeded for metric: generate_content_free_tier_requests, limit: 10",
    "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "37s");
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /37 segundos/);
});

await prueba("analizar: modelo de texto sin cuota gratis → 503 que pide facturación (sin nombrar el de imágenes)", async () => {
  gemini.respuesta = cuota("limit: 0", "GenerateRequestsPerDayPerProjectPerModel-FreeTier");
  const r = await pedir(analizar, { imagen: FOTO });
  assert.equal(r.status, 503);
  const { error } = await r.json();
  assert.match(error, /facturación/);
  assert.doesNotMatch(error, /GEMINI_IMAGE_MODEL/);
});

await prueba("probar: tope diario → 429 sin llamar a Gemini", async () => {
  db.imagenes = LIMITE_DIARIO_IMAGENES;
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 429);
  assert.equal(gemini.llamadas.length, 0);
});

await prueba("probar: falta la columna (sin migrar) → 503 que lo dice", async () => {
  db.sinColumna = true;
  const r = await pedir(probar, { imagen: FOTO, corte: "Rapado" });
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /db:migrar/);
  db.sinColumna = false;
});

console.log(`\n${ok} pruebas OK`);
