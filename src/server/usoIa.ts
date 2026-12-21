import { sql } from "./db";
import { ErrorIA } from "./gemini";

// Tope diario de usos de IA por persona (tabla uso_ia), compartido entre el
// análisis de comida, el de rostro y el resumen semanal. Solo cuentan los
// usos que salieron bien.
//
// Cómo se cuenta: ANTES de llamar a la IA se reserva un uso con una sola
// consulta que suma 1 solo si queda cupo (la fila queda bloqueada mientras
// tanto). Si la IA falla, el uso se devuelve. Antes se miraba cuántos iban y
// se sumaba al final: diez pedidos a la vez pasaban todos el chequeo y el
// tope se podía saltar.

export const LIMITE_DIARIO_IA = 40;

// Imágenes (probador de cortes): generar una cuesta mucho más que leer texto,
// por eso tienen su propio tope, más bajo.
export const LIMITE_DIARIO_IMAGENES = 8;

// El "día" del tope es el de Colombia/Perú (UTC-5, sin horario de verano):
// con current_date (UTC) el contador se reiniciaba a las 7 de la noche.
const HOY_LOCAL = "(now() at time zone 'America/Bogota')::date";

type Columna = "usos" | "imagenes";

// 42P01 = la tabla no existe; 42703 = la columna no existe: falta correr
// `npm run db:migrar`.
function siFaltaMigrar(e: unknown, columna: Columna): never {
  const code = (e as { code?: string })?.code;
  if (code === "42P01")
    throw new ErrorIA(
      "Falta la tabla uso_ia en la base de datos (hay que correr npm run db:migrar).",
      503,
    );
  if (code === "42703")
    throw new ErrorIA(
      `Falta la columna uso_ia.${columna} en la base de datos (hay que correr npm run db:migrar).`,
      503,
    );
  throw e;
}

/**
 * Suma 1 a `columna` de hoy solo si sigue por debajo de `limite`.
 * Devuelve cuántos lleva hoy contando este, o null si ya llegó al tope.
 */
async function reservar(usuarioId: string, columna: Columna, limite: number) {
  try {
    // La otra columna toma su DEFAULT 0
    const filas = (await sql().query(
      `insert into uso_ia (usuario_id, fecha, ${columna})
       values ($1, ${HOY_LOCAL}, 1)
       on conflict (usuario_id, fecha) do update set ${columna} = uso_ia.${columna} + 1
         where uso_ia.${columna} < $2
       returning ${columna} as n`,
      [usuarioId, limite],
    )) as { n: number }[];
    return filas[0] ? Number(filas[0].n) : null;
  } catch (e) {
    siFaltaMigrar(e, columna);
  }
}

/** Devuelve un uso reservado (la IA falló). Nunca lanza: solo lo anota. */
async function devolver(usuarioId: string, columna: Columna) {
  try {
    await sql().query(
      `update uso_ia set ${columna} = greatest(${columna} - 1, 0)
       where usuario_id = $1 and fecha = ${HOY_LOCAL}`,
      [usuarioId],
    );
  } catch (e) {
    console.log(`No se pudo devolver el uso de IA (${columna}):`, e);
  }
}

/** Reserva un uso de IA de hoy. null = ya llegó a LIMITE_DIARIO_IA. */
export const reservarUso = (usuarioId: string) =>
  reservar(usuarioId, "usos", LIMITE_DIARIO_IA);
export const devolverUso = (usuarioId: string) => devolver(usuarioId, "usos");

/** Reserva una imagen de hoy. null = ya llegó a LIMITE_DIARIO_IMAGENES. */
export const reservarImagen = (usuarioId: string) =>
  reservar(usuarioId, "imagenes", LIMITE_DIARIO_IMAGENES);
export const devolverImagen = (usuarioId: string) => devolver(usuarioId, "imagenes");

/**
 * Corre `fn` gastando un uso reservado: si `fn` lanza, el uso se devuelve y
 * el error sigue su camino. Así cada ruta no tiene que acordarse.
 */
export async function conUsoReservado<T>(
  devolverFn: () => Promise<void>,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    await devolverFn();
    throw e;
  }
}

/** Para el diagnóstico: ¿existe la tabla uso_ia? */
export async function tablaUsoIaExiste() {
  const filas = (await sql().query(
    "select to_regclass('public.uso_ia') is not null as existe",
  )) as { existe: boolean }[];
  return filas[0]?.existe === true;
}
