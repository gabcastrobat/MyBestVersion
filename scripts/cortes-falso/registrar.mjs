// Para probar el probador de cortes (src/server/cortes.ts y app/api/cortes/*)
// con node, sin red ni Neon: resuelve imports sin extensión y cambia "./db"
// por una base en memoria.   node --import ./scripts/cortes-falso/registrar.mjs ...
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
