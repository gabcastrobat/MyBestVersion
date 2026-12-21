// Pruebas del cliente HTTP de la app (src/sync/api.js), con un fetch falso.
//   npm run test:api
import assert from "node:assert/strict";
import { ErrorApi, llamar } from "../src/sync/api.js";

let ok = 0;
async function prueba(nombre, fn) {
  await fn();
  ok++;
  console.log("✓", nombre);
}

// fetch que solo responde cuando le cancelan la señal (servidor colgado)
const colgado = (url, init) =>
  new Promise((_, rechazar) => {
    init.signal.addEventListener("abort", () => rechazar(new Error("AbortError")));
  });

await prueba("servidor colgado → se rinde a tiempo con un mensaje claro", async () => {
  globalThis.fetch = colgado;
  const t0 = Date.now();
  await assert.rejects(llamar("/sync", { espera: 50 }), (e) => {
    assert.ok(e instanceof ErrorApi);
    assert.equal(e.status, 0);
    assert.match(e.message, /tardó demasiado/);
    return true;
  });
  assert.ok(Date.now() - t0 < 1000, "no espera de más");
});

await prueba("respuesta que se corta a mitad del cuerpo → también se rinde", async () => {
  globalThis.fetch = async (url, init) => ({
    ok: true,
    status: 200,
    json: () =>
      new Promise((_, rechazar) => {
        init.signal.addEventListener("abort", () => rechazar(new Error("AbortError")));
      }),
  });
  await assert.rejects(llamar("/sync", { espera: 50 }), /tardó demasiado/);
});

await prueba("sin internet → 'Sin conexión'", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Network request failed");
  };
  await assert.rejects(llamar("/sync"), (e) => e.status === 0 && /Sin conexión/.test(e.message));
});

await prueba("error del servidor → su mensaje y su status", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "Clave inválida." }), { status: 400 });
  await assert.rejects(llamar("/sync"), (e) => e.status === 400 && e.message === "Clave inválida.");
});

await prueba("404 sin mensaje → avisa que falta desplegar", async () => {
  globalThis.fetch = async () => new Response("", { status: 404 });
  await assert.rejects(llamar("/nueva"), /desplegarlo/);
});

await prueba("respuesta buena → los datos, con método, token y cuerpo", async () => {
  let visto;
  globalThis.fetch = async (url, init) => {
    visto = { url, ...init };
    return new Response(JSON.stringify({ versiones: { tareas: 7 } }), { status: 200 });
  };
  const r = await llamar("/sync", { metodo: "POST", token: "t1", cuerpo: { cambios: [] } });
  assert.deepEqual(r, { versiones: { tareas: 7 } });
  assert.equal(visto.url, "/api/sync");
  assert.equal(visto.method, "POST");
  assert.equal(visto.headers.Authorization, "Bearer t1");
  assert.equal(visto.body, JSON.stringify({ cambios: [] }));
  assert.ok(visto.signal, "siempre va con señal para poder cancelar");
});

// Si el reloj de 30 s quedara vivo después de una respuesta buena, este
// proceso tardaría 30 s en cerrar: el CI lo notaría.
console.log(`\n${ok} pruebas OK`);
