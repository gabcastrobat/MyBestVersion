// Autorizaciones de datos (Ley 1581 de 2012) y actividad de la cuenta.
// SOLO servidor. Las reglas puras viven en src/utils/legal.js.
import {
  autorizacionVigente,
  CLAVES_SENSIBLES,
  DIAS_EVENTOS,
  POLITICA_VERSION,
  ultimaPorTipo,
} from "../utils/legal.js";
import { sql } from "./db";
import { json } from "./http";

export type TipoAutorizacion = "tratamiento" | "sensibles";
export type Ultimas = Record<string, { otorgada: boolean; version: string; fecha: string | null }>;

/** Historial de autorizaciones → la última decisión de cada tipo. */
export async function autorizacionesDe(usuarioId: string): Promise<Ultimas> {
  const filas = (await sql()`
    select tipo, otorgada, version, creado_en
    from autorizaciones where usuario_id = ${usuarioId}
    order by creado_en, id
  `) as { tipo: string; otorgada: boolean; version: string; creado_en: string }[];
  return ultimaPorTipo(filas) as Ultimas;
}

export async function tieneAutorizacion(usuarioId: string, tipo: TipoAutorizacion) {
  return autorizacionVigente(await autorizacionesDe(usuarioId), tipo);
}

/**
 * Guarda una decisión (fila nueva: el historial es la prueba). Si se retira
 * la de datos sensibles, se suprimen de la nube en el acto (art. 8 lit. e):
 * se quedan solo en los teléfonos de la persona.
 */
export async function registrarAutorizacion(
  usuarioId: string,
  tipo: TipoAutorizacion,
  otorgada: boolean,
  ip: string,
  medio = "app",
) {
  await sql()`
    insert into autorizaciones (usuario_id, tipo, otorgada, version, medio, ip)
    values (${usuarioId}, ${tipo}, ${otorgada}, ${POLITICA_VERSION}, ${medio}, ${ip})
  `;
  if (tipo === "sensibles" && !otorgada) await suprimirSensibles(usuarioId);
}

/**
 * Borra de la nube las claves sensibles. Se borran las filas (no se ponen en
 * null): un null viajaría a los otros teléfonos y les borraría su copia.
 */
export async function suprimirSensibles(usuarioId: string) {
  await sql()`
    delete from datos_usuario
    where usuario_id = ${usuarioId} and clave = any(${CLAVES_SENSIBLES})
  `;
}

/** Anota un evento de la cuenta y borra los de más de DIAS_EVENTOS días. */
export async function anotarEvento(usuarioId: string, tipo: string, ip: string) {
  try {
    await sql()`insert into eventos_cuenta (usuario_id, tipo, ip) values (${usuarioId}, ${tipo}, ${ip})`;
    await sql()`
      delete from eventos_cuenta
      where usuario_id = ${usuarioId} and creado_en < now() - make_interval(days => ${DIAS_EVENTOS})
    `;
  } catch (e) {
    // La actividad es informativa: si falla (ej: falta migrar) no se frena
    // el inicio de sesión
    console.warn("No se pudo anotar el evento de la cuenta:", e instanceof Error ? e.message : e);
  }
}

/** Últimos eventos, con la IP recortada (la persona ve la red, no la IP entera). */
export async function eventosDe(usuarioId: string, limite = 20) {
  const filas = (await sql()`
    select tipo, ip, creado_en from eventos_cuenta
    where usuario_id = ${usuarioId}
    order by creado_en desc, id desc limit ${limite}
  `) as { tipo: string; ip: string; creado_en: string }[];
  return filas.map((f) => ({ tipo: f.tipo, red: recortarIp(f.ip), fecha: f.creado_en }));
}

/** 181.52.33.7 → 181.52.x.x · 2800:e2:1::5 → 2800:e2:… (minimización) */
export function recortarIp(ip: string) {
  if (!ip) return "";
  if (ip.includes(".")) return ip.split(".").slice(0, 2).join(".") + ".x.x";
  return ip.split(":").slice(0, 2).join(":") + ":…";
}

/** Respuesta 403 cuando falta una autorización (la app sabe cuál pedir). */
export function faltaAutorizacion(tipo: TipoAutorizacion) {
  const mensaje =
    tipo === "tratamiento"
      ? "Para seguir sincronizando, abre la app y acepta la Política de Tratamiento de Datos."
      : "Esta función usa datos sensibles (salud o fotos de tu cara). Actívala en Más → Privacidad y seguridad.";
  return json({ error: mensaje, autorizacion: tipo, politica: POLITICA_VERSION }, { status: 403 });
}
