import { json } from "../../src/server/http";
import { error, noAutorizado, usuarioDe } from "../../src/server/auth";
import { sql } from "../../src/server/db";
import { autorizacionesDe, faltaAutorizacion } from "../../src/server/legal";
import { autorizacionVigente, esClaveSensible } from "../../src/utils/legal.js";

// Sincronización de datos entre dispositivos.
//   GET  /api/sync?desde=N  → { cambios: [{ clave, valor, version }], version }
//   POST /api/sync { cambios: [{ clave, valor }] } → { versiones: { clave: version } }
// `valor` es el JSON que la app guarda localmente; null = clave borrada.
//
// Protección de datos (src/utils/legal.js):
// - Sin la autorización de tratamiento vigente no se sincroniza nada (403).
// - Sin la de datos sensibles, las claves sensibles (comida, bitácoras) ni se
//   guardan ni se devuelven: se quedan solo en el teléfono.

/** null = puede sincronizar; si no, la respuesta 403 que toca devolver. */
async function permisos(usuarioId: string) {
  const a = await autorizacionesDe(usuarioId);
  if (!autorizacionVigente(a, "tratamiento")) return { bloqueo: faltaAutorizacion("tratamiento") };
  return { bloqueo: null, sensibles: autorizacionVigente(a, "sensibles") };
}

const CLAVE_VALIDA = /^[a-z0-9_]{1,64}$/;
const MAX_CAMBIOS = 50;
const MAX_BYTES = 4 * 1024 * 1024;

export async function GET(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  const p = await permisos(usuario.id);
  if (p.bloqueo) return p.bloqueo;

  const desde = Number(new URL(request.url).searchParams.get("desde") ?? 0) || 0;
  const filas = (await sql()`
    select clave, valor, version::text as version
    from datos_usuario
    where usuario_id = ${usuario.id} and version > ${desde}
    order by version
  `) as { clave: string; valor: unknown; version: string }[];

  const cambios = filas
    .filter((f) => p.sensibles || !esClaveSensible(f.clave))
    .map((f) => ({ clave: f.clave, valor: f.valor, version: Number(f.version) }));
  // El cursor avanza hasta la última fila leída, aunque se haya filtrado
  const version = filas.length ? Number(filas[filas.length - 1].version) : desde;
  return json({ cambios, version });
}

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  const p = await permisos(usuario.id);
  if (p.bloqueo) return p.bloqueo;

  const texto = await request.text();
  if (texto.length > MAX_BYTES) return error("Demasiados datos en un solo envío.", 413);
  let cambios: { clave: string; valor: unknown }[];
  try {
    cambios = JSON.parse(texto).cambios;
  } catch {
    return error("JSON inválido.", 400);
  }
  if (!Array.isArray(cambios) || cambios.length === 0 || cambios.length > MAX_CAMBIOS) {
    return error(`Envía entre 1 y ${MAX_CAMBIOS} cambios.`, 400);
  }
  if (cambios.some((c) => typeof c?.clave !== "string" || !CLAVE_VALIDA.test(c.clave))) {
    return error("Clave inválida.", 400);
  }

  // Datos sensibles sin autorización: se ignoran (no se guardan en la nube)
  const omitidas = p.sensibles ? [] : cambios.filter((c) => esClaveSensible(c.clave)).map((c) => c.clave);
  if (omitidas.length) cambios = cambios.filter((c) => !esClaveSensible(c.clave));
  if (cambios.length === 0) return json({ versiones: {}, omitidas });

  const db = sql();
  // Todo en una transacción: o se guardan todos los cambios o ninguno
  const resultados = (await db.transaction(
    cambios.map(
      (c) => db`
        insert into datos_usuario (usuario_id, clave, valor)
        values (${usuario.id}, ${c.clave}, ${JSON.stringify(c.valor ?? null)}::jsonb)
        on conflict (usuario_id, clave) do update
          set valor = excluded.valor,
              version = nextval('datos_version_seq'),
              actualizado_en = now()
        returning clave, version::text as version
      `,
    ),
  )) as { clave: string; version: string }[][];

  const versiones = Object.fromEntries(resultados.map(([f]) => [f.clave, Number(f.version)]));
  return json({ versiones, omitidas });
}
