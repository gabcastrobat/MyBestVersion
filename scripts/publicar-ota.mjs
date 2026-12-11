// Publica una actualización (EAS Update) que SÍ le llega al APK instalado.
//
//   npm run app:update -- "Qué cambió"
//
// ¿Por qué no un `eas update` normal? La app usa runtimeVersion por
// "fingerprint": la huella sale de las librerías nativas, pero también de
// los scripts de package.json, .gitignore, eas.json... Cualquier cambio ahí
// (agregar una prueba) cambia la huella y la actualización deja de llegarle
// al APK, aunque el código siga siendo compatible.
//
// Este script toma la huella del último APK "preview" que compiló EAS, la
// pone un momento en app.json, publica y deja app.json como estaba.
//
// OJO: solo sirve para cambios de JavaScript. Si agregas una librería nativa,
// un permiso o un ícono, hace falta un APK nuevo (eas build).
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const mensaje = process.argv.slice(2).join(" ").trim() || "Actualización";
const APP_JSON = "app.json";

// Corre un comando (con shell: así funciona igual en Windows y en Linux/Mac)
function correr(comando, { capturar = false } = {}) {
  const r = spawnSync(comando, {
    shell: true,
    encoding: "utf8",
    stdio: capturar ? ["inherit", "pipe", "inherit"] : "inherit",
    maxBuffer: 50 * 1024 * 1024,
  });
  return { ok: r.status === 0, salida: r.stdout ?? "" };
}

const comillas = (t) => `"${t.replace(/"/g, "'")}"`;

// 1. Huella del último APK preview
console.log("Buscando la huella de tu último APK preview…");
const lista = correr(
  "npx eas-cli@latest build:list -p android --status finished --limit 10 --json --non-interactive",
  { capturar: true },
);
let build;
try {
  const inicio = lista.salida.indexOf("[");
  build = JSON.parse(lista.salida.slice(inicio)).find((b) => b.buildProfile === "preview");
} catch {
  build = undefined;
}
const huella = build?.runtime?.version ?? build?.runtimeVersion ?? "";

if (!/^[0-9a-f]{20,}$/i.test(huella)) {
  console.error("\nPARA: no encontré la huella del APK, así que no publico nada.");
  console.error("Revisa que tengas sesión en EAS (npx eas-cli login) y un build preview terminado.");
  process.exit(1);
}
console.log(`APK: ${build.createdAt?.slice(0, 10)} · commit ${(build.gitCommitHash ?? "").slice(0, 7)}`);
console.log(`Huella: ${huella}\n`);

// 2. Publicar con esa huella; app.json siempre vuelve a como estaba
const original = readFileSync(APP_JSON, "utf8");
let publicado = false;
try {
  const config = JSON.parse(original);
  config.expo.runtimeVersion = huella;
  writeFileSync(APP_JSON, JSON.stringify(config, null, 2) + "\n");

  const update =
    "npx eas-cli@latest update --channel preview --platform android --environment preview " +
    `--message ${comillas(mensaje)}`;
  // Un reintento: a veces la subida a Google Storage se corta (ECONNRESET)
  for (let intento = 1; intento <= 2 && !publicado; intento++) {
    if (intento > 1) console.log("\nFalló la subida, reintento una vez…\n");
    publicado = correr(update).ok;
  }
} finally {
  writeFileSync(APP_JSON, original);
}

if (!publicado) {
  console.error("\nNo se pudo publicar. Revisa tu conexión (VPN, antivirus) e intenta otra vez.");
  process.exit(1);
}
console.log("\nListo. En el celular: Más → Buscar actualización → Reiniciar.");
