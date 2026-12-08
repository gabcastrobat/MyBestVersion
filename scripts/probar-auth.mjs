// Pruebas de las reglas de contraseña y de la verificación del token de
// Google (sin red: se firma con claves propias que hacen de "Google").
//   npm run test:auth
import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { fuerzaPassword, MIN_PASSWORD, problemaPassword } from "../src/utils/reglasPassword.js";
import { verificarTokenGoogle } from "../src/server/google.ts";

let ok = 0;
async function prueba(nombre, fn) {
  await fn();
  ok++;
  console.log("✓", nombre);
}

// ─── Reglas de contraseña ────────────────────────────────────────────────

const ctx = { email: "gabriela.castro@correo.com", nombre: "Gabriela Castro" };

await prueba(`menos de ${MIN_PASSWORD} caracteres: no`, () => {
  assert.match(problemaPassword("corta123", ctx), /al menos 12/);
  assert.match(problemaPassword("Clave1!Abc", ctx), /al menos 12/);
});

await prueba("los emojis y tildes cuentan como 1 carácter", () => {
  assert.match(problemaPassword("ñañañaña🙂", ctx), /al menos/);
});

await prueba("comunes, también con mayúsculas o símbolos: no", () => {
  assert.match(problemaPassword("contraseña123", ctx), /más usadas/);
  assert.match(problemaPassword("Contrasena123", ctx), /más usadas/);
  assert.match(problemaPassword("Password1234", ctx), /más usadas/);
  assert.match(problemaPassword("MyBestVersion!", ctx), /más usadas/);
});

await prueba("secuencias del teclado o números: no", () => {
  assert.match(problemaPassword("123456789012", ctx), /secuencias/);
  assert.match(problemaPassword("qwertyuiopas", ctx), /secuencias/);
  assert.match(problemaPassword("987654321098", ctx), /secuencias/);
});

await prueba("repetir lo mismo: no", () => {
  assert.match(problemaPassword("aaaaaaaaaaaaaa", ctx), /mismo carácter/);
  assert.match(problemaPassword("abcabcabcabc", ctx), /mismo bloque/);
});

await prueba("armada con tu nombre o correo: no", () => {
  assert.match(problemaPassword("GabrielaCastro", ctx), /nombre o tu correo/);
  assert.match(problemaPassword("gabriela.castro1", ctx), /nombre o tu correo/);
});

await prueba("una frase larga sí, aunque traiga tu nombre", () => {
  assert.equal(problemaPassword("mi perro come mango verde", ctx), null);
  assert.equal(problemaPassword("gabriela sube al nevado del ruiz", ctx), null);
  assert.equal(problemaPassword("Tr4v3s!a-Lunar", ctx), null);
});

await prueba("medidor: vacía 0, débil 1, frase larga 4", () => {
  assert.equal(fuerzaPassword("", ctx).nivel, 0);
  assert.equal(fuerzaPassword("corta", ctx).nivel, 1);
  assert.equal(fuerzaPassword("mi perro come mango verde", ctx).nivel, 4);
  assert.ok(fuerzaPassword("tazaverdeazul", ctx).nivel >= 2);
});

// ─── Token de Google ─────────────────────────────────────────────────────

const AUD = "123-web.apps.googleusercontent.com";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
const claves = createLocalJWKSet({ keys: [jwk] });

function firmar(datos = {}, { iss = "https://accounts.google.com", aud = AUD, exp = "1h", clave = privateKey, alg = "RS256" } = {}) {
  return new SignJWT({ email: "Gabi@Gmail.com", email_verified: true, name: "Gabi", ...datos })
    .setProtectedHeader({ alg, kid: "k1" })
    .setIssuer(iss)
    .setAudience(aud)
    .setSubject("1098765")
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(clave);
}

await prueba("token válido: sub, correo en minúsculas y nombre", async () => {
  const g = await verificarTokenGoogle(await firmar(), [AUD], claves);
  assert.deepEqual(g, { sub: "1098765", email: "gabi@gmail.com", nombre: "Gabi" });
});

await prueba("acepta el emisor sin https", async () => {
  const g = await verificarTokenGoogle(await firmar({}, { iss: "accounts.google.com" }), [AUD], claves);
  assert.equal(g.sub, "1098765");
});

await prueba("token para OTRA app (audience): no", async () => {
  await assert.rejects(verificarTokenGoogle(await firmar({}, { aud: "otra-app" }), [AUD], claves));
});

await prueba("emisor que no es Google: no", async () => {
  await assert.rejects(verificarTokenGoogle(await firmar({}, { iss: "https://evil.example" }), [AUD], claves));
});

await prueba("correo sin verificar en Google: no", async () => {
  await assert.rejects(
    verificarTokenGoogle(await firmar({ email_verified: false }), [AUD], claves),
    /no está verificado/,
  );
});

await prueba("token vencido: no", async () => {
  const viejo = await firmar({}, { exp: Math.floor(Date.now() / 1000) - 60 });
  await assert.rejects(verificarTokenGoogle(viejo, [AUD], claves));
});

await prueba("firmado con otra clave: no", async () => {
  const otra = await generateKeyPair("RS256");
  await assert.rejects(verificarTokenGoogle(await firmar({}, { clave: otra.privateKey }), [AUD], claves));
});

await prueba("sin client IDs configurados o sin token: no", async () => {
  await assert.rejects(verificarTokenGoogle(await firmar(), [], claves));
  await assert.rejects(verificarTokenGoogle(undefined, [AUD], claves));
});

console.log(`\n${ok} pruebas OK`);
