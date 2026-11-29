import { error, noAutorizado, usuarioDe } from "../../src/server/auth";
import { sql } from "../../src/server/db";

// Sincronización de datos entre dispositivos.
//   GET  /api/sync?desde=N  → { cambios: [{ clave, valor, version }], version }
//   POST /api/sync { cambios: [{ clave, valor }] } → { versiones: { clave: version } }
// `valor` es el JSON que la app guarda localmente; null = clave borrada.

const CLAVE_VALIDA = /^[a-z0-9_]{1,64}$/;
const MAX_CAMBIOS = 50;
const MAX_BYTES = 4 * 1024 * 1024;

export async function GET(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

  const desde = Number(new URL(request.url).searchParams.get("desde") ?? 0) || 0;
  const filas = (await sql()`
    select clave, valor, version::text as version
    from datos_usuario
    where usuario_id = ${usuario.id} and version > ${desde}
    order by version
  `) as { clave: string; valor: unknown; version: string }[];

  const cambios = filas.map((f) => ({ clave: f.clave, valor: f.valor, version: Number(f.version) }));
  const version = cambios.length ? cambios[cambios.length - 1].version : desde;
  return Response.json({ cambios, version });
}

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();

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
  return Response.json({ versiones });
}
