// Tareas → Google Calendar. SOLO servidor.
//
// La persona conecta su cuenta una vez (OAuth web, ver app/api/google/*).
// Se pide el permiso más chico posible, `calendar.app.created`: la app crea
// su propio calendario "MyBestVersion" y solo puede tocar ese; nunca ve ni
// cambia el calendario principal. El refresh token se guarda cifrado.
//
// Variables del servidor:
//   GOOGLE_OAUTH_CLIENT_ID      client OAuth tipo "Web" (si falta, el primero de GOOGLE_CLIENT_IDS)
//   GOOGLE_OAUTH_CLIENT_SECRET  su secreto (eas env, visibilidad "secret")
//   GOOGLE_TOKENS_KEY           clave para cifrar los tokens (si falta, se usa JWT_SECRET)
import { decodeJwt, jwtVerify, SignJWT } from "jose";
import { secreto as secretoJwt } from "./auth";
import { cifrar, descifrar } from "./cifrado";
import { sql } from "./db";
import { hoyEn, planSincronizacion, type EventoGoogle, type Mapeo } from "./planGoogle";

export const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.app.created"];
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/calendar/v3";
const NOMBRE_CALENDARIO = "MyBestVersion";
// Llamadas a Google por sincronización (el resto sigue en la próxima)
const MAX_OPERACIONES = 40;
const AUDIENCIA_STATE = "mbv-google-calendar";

/** Error que se muestra tal cual a la persona. `reconectar` = el permiso ya no sirve. */
export class ErrorGoogle extends Error {
  reconectar: boolean;
  constructor(mensaje: string, reconectar = false) {
    super(mensaje);
    this.reconectar = reconectar;
  }
}

export function configGoogle() {
  const clientId =
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() ||
    (process.env.GOOGLE_CLIENT_IDS ?? "").split(",")[0]?.trim() ||
    "";
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) {
    throw new ErrorGoogle(
      "El servidor todavía no tiene configurado Google Calendar (faltan GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET).",
    );
  }
  return { clientId, clientSecret };
}

const claveTokens = () => process.env.GOOGLE_TOKENS_KEY || process.env.JWT_SECRET || "";

/** La misma URL de vuelta en /iniciar y en /callback (Google exige que coincidan). */
export const redirectDe = (request: Request) => `${new URL(request.url).origin}/api/google/callback`;

// ─── OAuth ─────────────────────────────────────────────────────────────────

/** URL de la pantalla de Google. `state` firmado: dice de quién es y vence en 10 min. */
export async function urlConexion(usuarioId: string, zona: string, redirect: string) {
  const { clientId } = configGoogle();
  const state = await new SignJWT({ zona })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(usuarioId)
    .setAudience(AUDIENCIA_STATE)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secretoJwt());
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Siempre pide permiso: así Google vuelve a entregar el refresh token
    prompt: "consent",
    include_granted_scopes: "false",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

export async function leerState(state: string) {
  const { payload } = await jwtVerify(state, secretoJwt(), {
    algorithms: ["HS256"],
    audience: AUDIENCIA_STATE,
  });
  if (!payload.sub || typeof payload.zona !== "string") throw new Error("state inválido");
  return { usuarioId: payload.sub, zona: payload.zona };
}

async function pedirToken(cuerpo: Record<string, string>) {
  const { clientId, clientSecret } = configGoogle();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...cuerpo, client_id: clientId, client_secret: clientSecret }),
  });
  const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (datos.error === "invalid_grant") {
      throw new ErrorGoogle("Google retiró el permiso. Vuelve a conectar tu cuenta.", true);
    }
    throw new ErrorGoogle(`Google no respondió bien (${res.status}). Intenta más tarde.`);
  }
  return datos;
}

/** Cambia el `code` de la vuelta por tokens + el correo de la cuenta. */
export async function canjearCodigo(code: string, redirect: string) {
  const t = await pedirToken({ code, redirect_uri: redirect, grant_type: "authorization_code" });
  if (typeof t.refresh_token !== "string" || typeof t.access_token !== "string") {
    throw new ErrorGoogle("Google no entregó el permiso permanente. Vuelve a intentarlo.");
  }
  const alcance = String(t.scope ?? "");
  if (!alcance.includes("calendar.app.created")) {
    throw new ErrorGoogle("Hay que dejar marcado el permiso del calendario para poder crear tus tareas.");
  }
  // El id_token viene directo de Google por HTTPS: se puede leer sin verificar firma
  let email = "";
  try {
    if (typeof t.id_token === "string") email = String(decodeJwt(t.id_token).email ?? "");
  } catch {}
  return { refresh: t.refresh_token, access: t.access_token, email };
}

async function accessDe(refreshCifrado: string) {
  let refresh: string;
  try {
    refresh = await descifrar(refreshCifrado, claveTokens());
  } catch {
    throw new ErrorGoogle("No se pudo leer el permiso guardado. Vuelve a conectar Google.", true);
  }
  const t = await pedirToken({ refresh_token: refresh, grant_type: "refresh_token" });
  return String(t.access_token);
}

/** Revoca el permiso en Google (si falla, igual se borra de nuestro lado). */
export async function revocar(refreshCifrado: string) {
  try {
    const refresh = await descifrar(refreshCifrado, claveTokens());
    await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refresh }),
    });
  } catch {}
}

// ─── Calendar API ──────────────────────────────────────────────────────────

async function api(access: string, metodo: string, ruta: string, cuerpo?: unknown) {
  const res = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (res.status === 401) throw new ErrorGoogle("Google retiró el permiso. Vuelve a conectar tu cuenta.", true);
  const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, ok: res.ok, datos };
}

const noExiste = (status: number) => status === 404 || status === 410;

/** Usa el calendario "MyBestVersion" que ya teníamos o crea uno nuevo. */
async function asegurarCalendario(access: string, calendarioId: string | null, zona: string) {
  if (calendarioId) {
    const r = await api(access, "GET", `/calendars/${encodeURIComponent(calendarioId)}`);
    if (r.ok) return calendarioId;
    if (!noExiste(r.status) && r.status !== 403) {
      throw new ErrorGoogle(`Google no respondió bien (${r.status}). Intenta más tarde.`);
    }
  }
  const r = await api(access, "POST", "/calendars", {
    summary: NOMBRE_CALENDARIO,
    description: "Tus tareas con fecha de MyBestVersion. Se actualiza solo desde la app.",
    timeZone: zona,
  });
  if (!r.ok || typeof r.datos.id !== "string") {
    throw new ErrorGoogle(`No se pudo crear el calendario en Google (${r.status}).`);
  }
  return r.datos.id;
}

async function crearEvento(access: string, cal: string, evento: EventoGoogle) {
  const r = await api(access, "POST", `/calendars/${encodeURIComponent(cal)}/events`, evento);
  if (!r.ok || typeof r.datos.id !== "string") throw new ErrorGoogle(`Google no creó el evento (${r.status}).`);
  return r.datos.id;
}

// ─── Base de datos ─────────────────────────────────────────────────────────

type FilaConexion = {
  email: string;
  refresh_cifrado: string;
  calendario_id: string | null;
  zona: string;
  ultimo_error: string | null;
  sincronizado_en: string | null;
};

export async function conexionDe(usuarioId: string) {
  const filas = (await sql()`
    select email, refresh_cifrado, calendario_id, zona, ultimo_error, sincronizado_en
    from google_calendario where usuario_id = ${usuarioId}
  `) as FilaConexion[];
  return filas[0] ?? null;
}

/** Guarda la conexión nueva (o la reemplaza) y deja listo el calendario. */
export async function guardarConexion(
  usuarioId: string,
  zona: string,
  tokens: { refresh: string; access: string; email: string },
) {
  const previa = await conexionDe(usuarioId);
  const calendarioId = await asegurarCalendario(tokens.access, previa?.calendario_id ?? null, zona);
  // Si es otro calendario (otra cuenta de Google), lo de antes ya no aplica
  if (previa && previa.calendario_id !== calendarioId) {
    await sql()`delete from google_eventos where usuario_id = ${usuarioId}`;
  }
  const refreshCifrado = await cifrar(tokens.refresh, claveTokens());
  await sql()`
    insert into google_calendario (usuario_id, email, refresh_cifrado, calendario_id, zona)
    values (${usuarioId}, ${tokens.email}, ${refreshCifrado}, ${calendarioId}, ${zona})
    on conflict (usuario_id) do update set
      email = excluded.email, refresh_cifrado = excluded.refresh_cifrado,
      calendario_id = excluded.calendario_id, zona = excluded.zona,
      conectado_en = now(), ultimo_error = null, sincronizando_hasta = null
  `;
}

export async function borrarConexion(usuarioId: string) {
  const c = await conexionDe(usuarioId);
  if (c) await revocar(c.refresh_cifrado);
  await sql()`delete from google_eventos where usuario_id = ${usuarioId}`;
  await sql()`delete from google_calendario where usuario_id = ${usuarioId}`;
}

// ─── Sincronizar ───────────────────────────────────────────────────────────

export type Resultado = {
  conectado: boolean;
  ocupado?: boolean;
  creados: number;
  actualizados: number;
  borrados: number;
  faltan: number;
  error?: string;
};

/**
 * Lleva las tareas con fecha (la clave `tareas` que sube la app) al
 * calendario "MyBestVersion". Idempotente: se puede llamar cuantas veces sea.
 * Un candado de 60 s evita que dos llamadas a la vez dupliquen eventos.
 */
export async function sincronizarTareas(usuarioId: string): Promise<Resultado> {
  const r: Resultado = { conectado: false, creados: 0, actualizados: 0, borrados: 0, faltan: 0 };
  const tomadas = (await sql()`
    update google_calendario set sincronizando_hasta = now() + interval '60 seconds'
    where usuario_id = ${usuarioId}
      and (sincronizando_hasta is null or sincronizando_hasta < now())
    returning usuario_id
  `) as unknown[];
  if (!tomadas.length) {
    const existe = await conexionDe(usuarioId);
    return { ...r, conectado: !!existe, ocupado: !!existe };
  }
  r.conectado = true;
  try {
    const c = (await conexionDe(usuarioId)) as FilaConexion;
    const access = await accessDe(c.refresh_cifrado);
    const cal = await asegurarCalendario(access, c.calendario_id, c.zona);
    if (cal !== c.calendario_id) {
      // Borraron el calendario en Google: se crea otro y se vuelve a llenar
      await sql()`update google_calendario set calendario_id = ${cal} where usuario_id = ${usuarioId}`;
      await sql()`delete from google_eventos where usuario_id = ${usuarioId}`;
    }
    const filas = (await sql()`
      select valor from datos_usuario where usuario_id = ${usuarioId} and clave = 'tareas'
    `) as { valor: unknown }[];
    const mapeos = (await sql()`
      select tarea_id, evento_id, huella, completada, fecha
      from google_eventos where usuario_id = ${usuarioId}
    `) as Mapeo[];
    const plan = planSincronizacion(filas[0]?.valor ?? [], mapeos, hoyEn(c.zona), c.zona);

    let ops = 0;
    const base = `/calendars/${encodeURIComponent(cal)}/events`;
    const anotar = (tareaId: string, eventoId: string, huella: string, t: { completada?: boolean; fecha?: string | null }) =>
      sql()`
        insert into google_eventos (usuario_id, tarea_id, evento_id, huella, completada, fecha)
        values (${usuarioId}, ${tareaId}, ${eventoId}, ${huella}, ${!!t.completada}, ${t.fecha ?? ""})
        on conflict (usuario_id, tarea_id) do update set
          evento_id = excluded.evento_id, huella = excluded.huella,
          completada = excluded.completada, fecha = excluded.fecha
      `;

    for (const p of plan.olvidar) {
      await sql()`delete from google_eventos where usuario_id = ${usuarioId} and tarea_id = ${p}`;
    }
    for (const p of plan.borrar) {
      if (ops++ >= MAX_OPERACIONES) break;
      const res = await api(access, "DELETE", `${base}/${encodeURIComponent(p.eventoId)}`);
      if (!res.ok && !noExiste(res.status)) throw new ErrorGoogle(`Google no borró un evento (${res.status}).`);
      await sql()`delete from google_eventos where usuario_id = ${usuarioId} and tarea_id = ${p.tareaId}`;
      r.borrados++;
    }
    for (const p of plan.actualizar) {
      if (ops++ >= MAX_OPERACIONES) break;
      const res = await api(access, "PUT", `${base}/${encodeURIComponent(p.eventoId)}`, p.evento);
      // Lo borraron a mano en Google: se vuelve a crear
      const id = res.ok ? p.eventoId : noExiste(res.status) ? await crearEvento(access, cal, p.evento) : null;
      if (!id) throw new ErrorGoogle(`Google no actualizó un evento (${res.status}).`);
      await anotar(p.tarea.id, id, p.huella, p.tarea);
      r.actualizados++;
    }
    for (const p of plan.crear) {
      if (ops++ >= MAX_OPERACIONES) break;
      const id = await crearEvento(access, cal, p.evento);
      await anotar(p.tarea.id, id, p.huella, p.tarea);
      r.creados++;
    }
    r.faltan = Math.max(0, plan.borrar.length + plan.actualizar.length + plan.crear.length - MAX_OPERACIONES);
    await sql()`
      update google_calendario set sincronizado_en = now(), ultimo_error = null
      where usuario_id = ${usuarioId}
    `;
  } catch (e) {
    const mensaje = e instanceof ErrorGoogle ? e.message : "No se pudo sincronizar con Google.";
    if (!(e instanceof ErrorGoogle)) console.warn("Google Calendar:", e instanceof Error ? e.message : e);
    r.error = mensaje;
    await sql()`update google_calendario set ultimo_error = ${mensaje} where usuario_id = ${usuarioId}`;
  } finally {
    await sql()`update google_calendario set sincronizando_hasta = null where usuario_id = ${usuarioId}`;
  }
  return r;
}
