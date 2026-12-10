// Pruebas rápidas del motor del Armario (JS puro, sin React).
//   node scripts/probar-motor.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { analizarClima as analizarClimaPuro } from "../src/armario/analisisClima.js";
import { coloresDominantes, deltaE2000, esNeutro, hexALab } from "../src/armario/color.js";
import { PRENDAS_EJEMPLO } from "../src/armario/ejemplos.js";
import { faltantes, outfitsConPrenda, recomendar, reglasDuras } from "../src/armario/motor.js";
import { colorDelTitulo, necesidades, prendaDesdeProducto, tipoDelTitulo } from "../src/armario/tienda.js";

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

prueba("Todo outfit lleva camiseta y nunca buzo + chaqueta juntos", () => {
  const climas = [
    { tempAparenteMax: 9, tempAparenteMin: 3, probLluvia: 10, uvMax: 2 },
    { tempAparenteMax: 15, tempAparenteMin: 8, probLluvia: 80, uvMax: 3 },
    { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 },
    { tempAparenteMax: 30, tempAparenteMin: 24, probLluvia: 0, uvMax: 9 },
  ];
  for (const clima of climas) {
    for (const ocasion of [null, "UNIVERSIDAD", "EVENTO_FORMAL", "DEPORTE"]) {
      const { outfits } = recomendar(prendas, { clima, analisis: analizarClimaPuro(clima), ocasion, ahora });
      outfits.forEach((o) => {
        assert.ok(["camiseta", "polo", "top", "deportiva"].includes(o.superior?.subtipo), `sin camiseta: ${o.id}`);
        const buzo = o.lista.some((p) => ["buzo", "hoodie"].includes(p.subtipo));
        const chaqueta = o.lista.some((p) => p.tipo === "EXTERIOR");
        assert.ok(!(buzo && chaqueta), `buzo + chaqueta: ${o.id}`);
      });
    }
  }
});

prueba("En torno a una chaqueta no sale buzo, y en torno a un buzo no sale chaqueta", () => {
  const clima = { tempAparenteMax: 12, tempAparenteMin: 6, probLluvia: 0, uvMax: 2 };
  const ctx = { clima, analisis: analizarClimaPuro(clima), ahora };
  const chaqueta = prendas.find((p) => p.tipo === "EXTERIOR");
  const buzo = prendas.find((p) => p.subtipo === "buzo");
  outfitsConPrenda(prendas, chaqueta, ctx).outfits.forEach((o) =>
    assert.ok(!o.lista.some((p) => ["buzo", "hoodie"].includes(p.subtipo))),
  );
  outfitsConPrenda(prendas, buzo, ctx).outfits.forEach((o) => assert.ok(!o.exterior));
});

prueba("Faldas, vestidos, blusas y tacones guardados no se recomiendan", () => {
  const viejas = [
    { id: "f1", tipo: "FALDA", subtipo: "midi", colorPrincipal: "#3B5323", estado: "ACTIVA" },
    { id: "v1", tipo: "VESTIDO", subtipo: "midi", colorPrincipal: "#1B2A49", estado: "ACTIVA" },
    { id: "t1", tipo: "CALZADO", subtipo: "tacones", colorPrincipal: "#1C1C1C", estado: "ACTIVA" },
    { id: "b1", tipo: "SUPERIOR", subtipo: "blusa", colorPrincipal: "#F48FB1", estado: "ACTIVA" },
  ];
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const { outfits } = recomendar([...prendas, ...viejas], { clima, analisis: analizarClimaPuro(clima), ahora });
  assert.ok(outfits.length > 0);
  outfits.forEach((o) => assert.ok(!o.lista.some((p) => ["f1", "v1", "t1", "b1"].includes(p.id))));
});

prueba("Sin camiseta no hay outfit y se pide una", () => {
  const sinCamiseta = prendas.filter((p) => !["camiseta", "polo", "top", "deportiva"].includes(p.subtipo));
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const r = recomendar(sinCamiseta, { clima, analisis: analizarClimaPuro(clima), ahora });
  assert.equal(r.outfits.length, 0);
  assert.ok(r.faltan.includes("una camiseta"));
});

prueba("Faltantes en armario vacío", () => {
  assert.equal(faltantes([]).length, 3);
});

prueba("Outfits en torno a una prenda: todos la llevan y no se repiten", () => {
  const hoodie = prendas.find((p) => p.subtipo === "hoodie");
  const clima = { tempAparenteMax: 18, tempAparenteMin: 12, probLluvia: 0, uvMax: 3 };
  const { outfits } = outfitsConPrenda(prendas, hoodie, { clima, analisis: analizarClimaPuro(clima), ahora });
  assert.ok(outfits.length >= 3, `solo ${outfits.length}`);
  assert.ok(outfits.every((o) => o.lista.some((p) => p.id === hoodie.id)));
  assert.equal(new Set(outfits.map((o) => o.id)).size, outfits.length);
});

prueba("Prenda de calor en día frío: se arma igual para día templado", () => {
  const sandalias = prendas.find((p) => p.subtipo === "sandalias");
  const clima = { tempAparenteMax: 9, tempAparenteMin: 4, probLluvia: 90, uvMax: 1 };
  const r = outfitsConPrenda(prendas, sandalias, { clima, analisis: analizarClimaPuro(clima), ahora });
  assert.ok(r.outfits.length > 0);
  assert.equal(r.sinClima, true);
});

prueba("Tienda: título del producto → tipo y color", () => {
  assert.deepEqual(tipoDelTitulo("Buzo Hoodie Mujer Seven Seven"), { tipo: "SUPERIOR", subtipo: "hoodie" });
  assert.deepEqual(tipoDelTitulo("Chaqueta jean oversize hombre"), { tipo: "EXTERIOR", subtipo: "jean" });
  assert.deepEqual(tipoDelTitulo("Camiseta básica"), { tipo: "SUPERIOR", subtipo: "camiseta" });
  assert.equal(colorDelTitulo("Hoodie Club Varsity Hombre-Negro"), "#1C1C1C");
  assert.equal(colorDelTitulo("Jean azul oscuro slim"), "#1B2A49");
  assert.equal(colorDelTitulo("Tenis retro runner en cuero"), null);
});

prueba("Tienda: armario sin calzado ni chaqueta pide eso primero", () => {
  const sinZapatos = prendas.filter((p) => !["CALZADO", "EXTERIOR"].includes(p.tipo));
  const n = necesidades(sinZapatos, { silueta: "MASCULINA" });
  assert.equal(n[0].tipo, "CALZADO");
  assert.ok(n.some((x) => x.tipo === "EXTERIOR"));
  const p = prendaDesdeProducto({ id: "x:1", title: "Tenis blancos cuero", image: "https://x/y.jpg", url: "https://x" }, n[0]);
  assert.equal(p.tipo, "CALZADO");
  assert.equal(p.colorPrincipal, "#F5F5F2");
});

prueba("Tienda: en clima cálido el acento de color es una camiseta, no un buzo", () => {
  const neutras = prendas.filter((p) => p.esNeutro !== false);
  const calor = analizarClimaPuro({ tempAparenteMax: 34, tempAparenteMin: 27, probLluvia: 10, uvMax: 10 });
  const acento = necesidades(neutras, { silueta: "MASCULINA" }, null, calor).find((n) => /acento/.test(n.razon));
  if (acento) assert.equal(acento.subtipo, "camiseta");
});

console.log(`\n${ok} pruebas OK`);
