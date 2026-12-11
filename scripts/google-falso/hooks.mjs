// Resolución de imports para las pruebas del servidor de Google (ver registrar.mjs)
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const FAKE_DB = pathToFileURL(new URL("./db.mjs", import.meta.url).pathname).href;
export async function resolve(spec, ctx, next) {
  if (spec === "./db" && ctx.parentURL?.includes("/src/server/")) return { url: FAKE_DB, shortCircuit: true };
  if (spec.startsWith(".") && !/\.[cm]?[jt]s$/.test(spec) && ctx.parentURL) {
    for (const ext of [".ts", ".js"]) {
      const u = new URL(spec + ext, ctx.parentURL);
      if (existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true };
    }
  }
  return next(spec, ctx);
}
