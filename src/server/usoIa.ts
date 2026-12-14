import { sql } from "./db";
import { ErrorIA } from "./gemini";

// Tope diario de usos de IA por persona (tabla uso_ia), compartido entre el
// análisis de comida y el resumen semanal. Solo cuentan los usos que
// salieron bien.

export const LIMITE_DIARIO_IA = 40;

// El "día" del tope es el de Colombia/Perú (UTC-5, sin horario de verano):
// con current_date (UTC) el contador se reiniciaba a las 7 de la noche.
const HOY_LOCAL = "(now() at time zone 'America/Bogota')::date";

// 42P01 = la tabla no existe: falta correr `npm run db:migrar`.
function siFaltaLaTabla(e: unknown): never {
  if ((e as { code?: string })?.code === "42P01")
    throw new ErrorIA(
      "Falta la tabla uso_ia en la base de datos (hay que correr npm run db:migrar).",
      503,
    );
  throw e;
}

/** Usos que ya hizo hoy. */
export async function usosDeHoy(usuarioId: string) {
  try {
    const filas = (await sql().query(
      `select usos from uso_ia where usuario_id = $1 and fecha = ${HOY_LOCAL}`,
      [usuarioId],
    )) as { usos: number }[];
    return filas[0]?.usos ?? 0;
  } catch (e) {
    siFaltaLaTabla(e);
  }
}

/** Suma un uso de hoy. Se llama DESPUÉS de una respuesta exitosa. */
export async function contarUso(usuarioId: string) {
  try {
    await sql().query(
      `insert into uso_ia (usuario_id, fecha, usos)
       values ($1, ${HOY_LOCAL}, 1)
       on conflict (usuario_id, fecha) do update set usos = uso_ia.usos + 1`,
      [usuarioId],
    );
  } catch (e) {
    siFaltaLaTabla(e);
  }
}

/** Para el diagnóstico: ¿existe la tabla uso_ia? */
export async function tablaUsoIaExiste() {
  const filas = (await sql().query(
    "select to_regclass('public.uso_ia') is not null as existe",
  )) as { existe: boolean }[];
  return filas[0]?.existe === true;
}

// ─── Imágenes (probador de cortes) ───
// Generar una imagen cuesta mucho más que leer texto: tope aparte y más bajo.
export const LIMITE_DIARIO_IMAGENES = 8;

// 42703 = la columna no existe: igual que arriba, falta `npm run db:migrar`.
function siFaltaLaColumna(e: unknown): never {
  if ((e as { code?: string })?.code === "42703")
    throw new ErrorIA(
      "Falta la columna uso_ia.imagenes en la base de datos (hay que correr npm run db:migrar).",
      503,
    );
  siFaltaLaTabla(e);
}

/** Imágenes que ya generó hoy. */
export async function imagenesDeHoy(usuarioId: string) {
  try {
    const filas = (await sql().query(
      `select imagenes from uso_ia where usuario_id = $1 and fecha = ${HOY_LOCAL}`,
      [usuarioId],
    )) as { imagenes: number }[];
    return filas[0]?.imagenes ?? 0;
  } catch (e) {
    siFaltaLaColumna(e);
  }
}

/** Suma una imagen de hoy. Se llama DESPUÉS de una generación exitosa. */
export async function contarImagen(usuarioId: string) {
  try {
    await sql().query(
      `insert into uso_ia (usuario_id, fecha, usos, imagenes)
       values ($1, ${HOY_LOCAL}, 0, 1)
       on conflict (usuario_id, fecha) do update set imagenes = uso_ia.imagenes + 1`,
      [usuarioId],
    );
  } catch (e) {
    siFaltaLaColumna(e);
  }
}
