// Para probar la protección de datos (src/server/legal.ts y sus rutas) con
// node, sin red ni Neon: resuelve imports sin extensión y cambia "./db" por
// una base en memoria.   node --import ./scripts/legal-falso/registrar.mjs ...
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
