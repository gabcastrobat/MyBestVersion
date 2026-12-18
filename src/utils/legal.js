// Reglas de protección de datos que comparten la app y el servidor.
// Marco: Ley 1581 de 2012 (habeas data) y su reglamento, el Decreto 1377 de
// 2013, hoy compilado en el Decreto 1074 de 2015. Ver docs/SEGURIDAD.md.
//
// Sin dependencias y con extensiones explícitas en los imports: así lo
// pueden usar las pantallas, las rutas +api.ts y las pruebas con node.

// Versión de la Política de Tratamiento (public/privacidad.html). Súbela
// SOLO si la política cambia en algo sustancial (nuevas finalidades, nuevos
// encargados, otra transferencia internacional): todas las cuentas tendrán
// que volver a autorizar antes de seguir sincronizando.
export const POLITICA_VERSION = "2026-12-18";

// Ruta pública de la política (se sirve desde public/, en el mismo dominio
// del servidor: https://mybestversion.expo.app/privacidad.html).
export const RUTA_POLITICA = "/privacidad.html";

/**
 * Las dos autorizaciones que se piden:
 *  - tratamiento: obligatoria para tener cuenta (art. 9 Ley 1581: previa,
 *    expresa e informada). Incluye la transferencia internacional a los
 *    proveedores (art. 26 lit. a).
 *  - sensibles: OPCIONAL. Datos de salud (comidas, peso, agua, ayuno) y el
 *    diario (ánimo). Art. 6: se necesita autorización explícita y nada de la
 *    app puede depender de que la des (art. 6 Decreto 1377).
 */
export const TIPOS_AUTORIZACION = ["tratamiento", "sensibles"];

// Claves del almacenamiento con datos sensibles. Sin la autorización
// "sensibles" NO viajan a la nube: se quedan solo en el teléfono.
// (Las fotos de la cara del probador de cortes nunca se sincronizan.)
export const CLAVES_SENSIBLES = ["comida", "bitacoras"];

export function esClaveSensible(clave) {
  return CLAVES_SENSIBLES.includes(clave);
}

/**
 * Última decisión de cada tipo a partir del historial (filas en orden de
 * fecha ascendente: { tipo, otorgada, version, creado_en }).
 * El historial nunca se edita: cada cambio es una fila nueva (prueba de la
 * autorización, art. 17 lit. b Ley 1581).
 */
export function ultimaPorTipo(filas) {
  const ultima = {};
  for (const f of filas ?? []) {
    if (!TIPOS_AUTORIZACION.includes(f.tipo)) continue;
    ultima[f.tipo] = {
      otorgada: !!f.otorgada,
      version: f.version,
      fecha: f.creado_en ?? null,
    };
  }
  return ultima;
}

/** ¿La autorización de este tipo vale hoy? */
export function autorizacionVigente(ultima, tipo) {
  const a = ultima?.[tipo];
  if (!a?.otorgada) return false;
  // La de tratamiento se ata a la versión de la política que se aceptó
  if (tipo === "tratamiento") return a.version === POLITICA_VERSION;
  return true;
}

/** Fecha (Date | string | null) → segundos Unix, o null. */
function segundos(fecha) {
  if (!fecha) return null;
  const ms = new Date(fecha).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

/**
 * ¿Un token emitido en `iat` (segundos) sigue valiendo? Deja de valer si es
 * anterior a cualquiera de los cortes: cambio de contraseña o "cerrar sesión
 * en todos los dispositivos". Se compara en segundos (como `iat`): el token
 * nuevo se emite en el mismo segundo del corte y debe seguir valiendo.
 */
export function tokenVigente(iat, ...cortes) {
  if (iat === undefined || iat === null) return true;
  for (const c of cortes) {
    const s = segundos(c);
    if (s !== null && iat < s) return false;
  }
  return true;
}

// Eventos de seguridad que se le muestran a la persona ("Actividad de tu
// cuenta") para que note un acceso que no fue suyo.
export const EVENTOS_CUENTA = {
  login: "Inicio de sesión",
  login_google: "Inicio de sesión con Google",
  registro: "Cuenta creada",
  password_cambiada: "Contraseña cambiada",
  password_restablecida: "Contraseña restablecida con código",
  sesiones_cerradas: "Se cerraron todas las sesiones",
  autorizacion: "Cambio en tus autorizaciones de datos",
};

// Cuánto se guarda la actividad de la cuenta (minimización: art. 4 lit. d).
export const DIAS_EVENTOS = 90;

/** Datos mínimos que deben llegar al aceptar la política en el registro. */
export function aceptacionValida(acepta) {
  return !!acepta && acepta.politica === true && acepta.edad === true;
}
