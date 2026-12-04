// Pruebas de los widgets: arma sus árboles con la librería REAL
// (buildWidgetTree, lo mismo que se manda al launcher), sin teléfono.
//   npm run test:widgets
//
// react-native se reemplaza por un módulo falso mínimo: con Platform "ios"
// la librería usa su módulo nativo de mentira y no busca el de Android.
const path = require("path");
const fs = require("fs");
const Module = require("module");
const ROOT = path.resolve(__dirname, "..");
const babel = require(ROOT + "/node_modules/@babel/core");

const rnFalso = { StyleSheet: { create: (s) => s }, View: "View", Image: "Image", Platform: { OS: "ios" }, NativeModules: {}, TurboModuleRegistry: { getEnforcing() {} }, AppRegistry: {} };
const resolverOriginal = Module._resolveFilename;
Module._resolveFilename = function (req, parent, ...r) {
  if (req === "react-native") return "react-native-falso";
  if (req === "react-native-android-widget") return ROOT + "/node_modules/react-native-android-widget/lib/commonjs/index.js";
  if (parent?.filename?.startsWith(ROOT + "/src") && req.startsWith(".")) {
    const base = path.resolve(path.dirname(parent.filename), req);
    for (const ext of ["", ".js", ".jsx"]) if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return base + ext;
  }
  return resolverOriginal.call(this, req, parent, ...r);
};
require.cache["react-native-falso"] = { id: "react-native-falso", filename: "react-native-falso", loaded: true, exports: rnFalso };
const cargar = Module._extensions[".js"];
Module._extensions[".jsx"] = Module._extensions[".js"] = function (m, file) {
  if (!file.startsWith(ROOT + "/src")) return cargar(m, file);
  const { code } = babel.transformSync(fs.readFileSync(file, "utf8"), {
    filename: file, babelrc: false, configFile: false,
    plugins: [[ROOT + "/node_modules/@babel/plugin-transform-react-jsx", { runtime: "automatic" }], ROOT + "/node_modules/@babel/plugin-transform-modules-commonjs"],
  });
  m._compile(code, file);
};
Module.globalPaths.push(ROOT + "/node_modules");
process.env.NODE_PATH = ROOT + "/node_modules"; Module._initPaths();

const assert = require("assert/strict");
const { buildWidgetTree } = require(ROOT + "/node_modules/react-native-android-widget/lib/commonjs/api/build-widget-tree.js");
const { WidgetHoy, WidgetRacha } = require(ROOT + "/src/widgets/disenos.jsx");

const estado = {
  conSesion: true,
  racha: { actual: 5, mejor: 9, hoyHecho: false, enPeligro: true },
  semana: Array.from({ length: 7 }, (_, i) => ({ fecha: `2026-12-0${i + 1}`, activo: i % 2 === 0 })),
  hechos: 1, total: 4,
  pendientesItems: [
    { tipo: "habito", id: "h1", nombre: "Meditar" },
    { tipo: "habito", id: "h2", nombre: "Leer 10 páginas" },
    { tipo: "tarea", id: "t1", nombre: "Pagar arriendo" },
  ],
};
const clickables = (n, out = []) => { const p = n.props || {}; if (p.clickAction) out.push({ accion: p.clickAction, datos: p.clickActionData, label: p.accessibilityLabel }); (n.children || []).forEach((c) => clickables(c, out)); return out; };
const textos = (n, out = []) => { if (n.type === "TextWidget") out.push(n.props.text); (n.children || []).forEach((c) => textos(c, out)); return out; };

// 1. Normal, alto 110 → 2 filas tocables + "+ 1 más"
let arbol = buildWidgetTree(WidgetHoy({ estado, privado: false, alto: 110 }));
let marcas = clickables(arbol).filter((c) => c.accion === "MARCAR");
assert.deepEqual(marcas.map((m) => m.datos), [{ tipo: "habito", id: "h1" }, { tipo: "habito", id: "h2" }]);
assert.equal(marcas[0].label, "Marcar hábito: Meditar");
assert.ok(textos(arbol).includes("+ 1 más"));
console.log("✓ 2 filas tocables con tipo e id, y '+ 1 más'");

// 2. Alto 180 → 3 filas, la tarea con su verbo
arbol = buildWidgetTree(WidgetHoy({ estado, privado: false, alto: 200 }));
marcas = clickables(arbol).filter((c) => c.accion === "MARCAR");
assert.equal(marcas.length, 3);
assert.equal(marcas[2].label, "Completar tarea: Pagar arriendo");
console.log("✓ widget alto: 3 filas, la tarea se 'completa'");

// 3. Marcando h1 → se ve ✓ y deja de ser tocable (no se marca dos veces)
arbol = buildWidgetTree(WidgetHoy({ estado, privado: false, alto: 110, marcando: "h1" }));
marcas = clickables(arbol).filter((c) => c.accion === "MARCAR");
assert.deepEqual(marcas.map((m) => m.datos.id), ["h2"]);
assert.ok(textos(arbol).includes("✓"));
console.log("✓ la fila tocada se ve hecha al instante y no se puede volver a tocar");

// 4. Privado (huella) → sin nombres ni filas tocables
arbol = buildWidgetTree(WidgetHoy({ estado, privado: true, alto: 110 }));
assert.equal(clickables(arbol).filter((c) => c.accion === "MARCAR").length, 0);
assert.ok(!textos(arbol).includes("Meditar"));
assert.ok(textos(arbol).includes("3 pendientes"));
console.log("✓ con bloqueo: sin nombres ni marcas, solo '3 pendientes'");

// 5. Orden de zonas táctiles: las filas van DESPUÉS (encima) del fondo OPEN_APP
const ids = [];
(function rec(n, id) { if (n.props?.clickAction) ids.push([id, n.props.clickAction]); (n.children || []).forEach((c, i) => rec(c, `${id}-${i}`)); })({ children: [buildWidgetTree(WidgetHoy({ estado, privado: false, alto: 110 }))] }, "0");
const orden = ids.sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
assert.equal(orden[0], "OPEN_APP");
assert.ok(orden.indexOf("MARCAR") > orden.indexOf("OPEN_URI"));
console.log("✓ orden nativo:", orden.join(" → "), "(el último queda encima)");

// 6. Racha y sin sesión siguen armándose
buildWidgetTree(WidgetRacha({ estado }));
buildWidgetTree(WidgetHoy({ estado: { conSesion: false }, privado: false, alto: 110 }));
console.log("✓ widget Racha y 'sin sesión' se arman sin errores");
console.log("\n6 pruebas OK");
