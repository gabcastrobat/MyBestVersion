// Para probar src/server/googleCalendar.ts con node sin red ni Neon:
// resuelve los imports sin extensión (.ts) y cambia "./db" por una base en
// memoria (google-falso/db.mjs).   node --import ./scripts/google-falso/registrar.mjs ...
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
