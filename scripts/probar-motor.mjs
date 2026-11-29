// Pruebas rápidas del motor del Armario (JS puro, sin React).
//   node scripts/probar-motor.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { analizarClima as analizarClimaPuro } from "../src/armario/analisisClima.js";
import { coloresDominantes, deltaE2000, esNeutro, hexALab } from "../src/armario/color.js";
import { PRENDAS_EJEMPLO } from "../src/armario/ejemplos.js";
import { faltantes, recomendar, reglasDuras } from "../src/armario/motor.js";

const require = createRequire(import.meta.url);
const paletas = require("../src/armario/paletas.json").paletas;

let ok = 0;
function prueba(nombre, fn) {
  fn();
  ok++;
  console.log("✓", nombre);
}

prueba("ΔE2000 de valores de referencia (Sharma 2005)", () => {
  const d = deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485]);
  assert.ok(Math.abs(d - 2.0425) < 0.001, `obtuve ${d}`);
});

prueba("Neutros: gris, beige y marino sí; rojo no", () => {
  assert.equal(esNeutro("#808080"), true);
  assert.equal(esNeutro("#E8D5B5"), true);
  assert.equal(esNeutro("#1B2A49"), true);
  assert.equal(esNeutro("#E4002B"), false);
});

prueba("k-means ignora el fondo y encuentra la prenda", () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const prenda = x > 4 && x < 15 && y > 3 && y < 17;
      const c = prenda ? [200, 20, 40] : [235, 235, 230];
      rgba.set([...c, 255], i);
    }
  }
  const colores = coloresDominantes(rgba, w, h);
  const dE = deltaE2000(hexALab(colores[0].hex), hexALab("#C81428"));
  assert.ok(dE < 5, `color principal ${colores[0].hex}`);
});

const ahora = Date.now();
const prendas = PRENDAS_EJEMPLO.map((p, i) => ({ ...p, id: `p${i}`, estado: "ACTIVA" }));

prueba("Con lluvia nunca recomienda sandalias", () => {
  const clima = { tempAparenteMax: 15, tempAparenteMin: 8, probLluvia: 80, uvMax: 3 };
  const analisis = analizarClimaPuro(clima);
  const { outfits } = recomendar(prendas, { clima, analisis, ahora });
  assert.ok(outfits.length > 0);
  outfits.forEach((o) => assert.notEqual(o.calzado?.subtipo, "sandalias"));
});

prueba("Día frío → outfit del día abrigado", () => {
  const clima = { tempAparenteMax: 9, tempAparenteMin: 3, probLluvia: 10, uvMax: 2 };
  const analisis = analizarClimaPuro(clima);
  const { outfits } = recomendar(prendas, { clima, analisis, ahora });
  assert.ok(outfits[0].abrigo >= 3.5, `abrigo ${outfits[0].abrigo}`);
});

prueba("Día caluroso → sin abrigo largo", () => {
  const clima = { tempAparenteMax: 30, tempAparenteMin: 24, probLluvia: 0, uvMax: 9 };
  const analisis = analizarClimaPuro(clima);
  const { outfits } = recomendar(prendas, { clima, analisis, ahora });
  assert.notEqual(outfits[0].exterior?.subtipo, "abrigo");
});

prueba("Evento formal rechaza tenis y jogger", () => {
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const analisis = analizarClimaPuro(clima);
  const { outfits } = recomendar(prendas, { clima, analisis, ocasion: "EVENTO_FORMAL", ahora });
  outfits.forEach((o) => {
    if (o.relajado) return;
    assert.ok(reglasDuras(o, analisis, "EVENTO_FORMAL"));
  });
});

prueba("Rotación: un outfit usado ayer no sale primero", () => {
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const analisis = analizarClimaPuro(clima);
  const primero = recomendar(prendas, { clima, analisis, ahora }).outfits[0];
  const historial = [{ clave: primero.id, fecha: new Date(ahora - 86400000).toISOString() }];
  const usadas = prendas.map((p) =>
    primero.lista.some((x) => x.id === p.id) ? { ...p, ultimaVezUsada: new Date(ahora - 86400000).toISOString() } : p,
  );
  const segundo = recomendar(usadas, { clima, analisis, historial, ahora }).outfits[0];
  assert.notEqual(segundo.id, primero.id);
});

prueba("Diversidad: outfits del carrusel comparten ≤1 prenda de ropa", () => {
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const { outfits } = recomendar(prendas, { clima, analisis: analizarClimaPuro(clima), ahora });
  const ropa = (o) => o.lista.filter((p) => !["CALZADO", "ACCESORIO"].includes(p.tipo)).map((p) => p.id);
  for (let i = 0; i < Math.min(outfits.length, 4); i++) {
    for (let j = i + 1; j < Math.min(outfits.length, 4); j++) {
      const comunes = ropa(outfits[i]).filter((id) => ropa(outfits[j]).includes(id));
      assert.ok(comunes.length <= 1);
    }
  }
});

prueba("Colorimetría influye en el puntaje", () => {
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const paleta = paletas.find((p) => p.estacion === "INVIERNO" && p.subtipo === "BRILLANTE");
  const { outfits } = recomendar(prendas, { clima, analisis: analizarClimaPuro(clima), paleta, ahora });
  assert.ok(outfits[0].razones.length > 0);
});

prueba("Faltantes en armario vacío", () => {
  assert.equal(faltantes([]).length, 3);
});

console.log(`\n${ok} pruebas OK`);
