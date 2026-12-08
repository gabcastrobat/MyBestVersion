// Códigos de 6 dígitos que llegan al correo. SOLO servidor.
// Sirven para: confirmar que el correo es tuyo (verificar), crear una
// contraseña nueva si la olvidaste (recuperar) y confirmar que quieres
// borrar la cuenta cuando entras con Google (borrar).
//
// Seguridad:
// - En la base solo se guarda un HMAC del código (con JWT_SECRET): si la
//   base se filtrara, los códigos no se pueden sacar probando el millón.
// - Vencen a los 15 minutos y aguantan 5 intentos; después hay que pedir otro.
// - Máx. 5 correos por hora a una dirección y 20 por hora desde una IP,
//   y 60 s entre uno y otro: nadie puede usar la app para llenarle el
//   buzón a otra persona.
import { secreto } from "./auth";
import { enviarCorreo } from "./correo";
import { sql } from "./db";

export type Proposito = "verificar" | "recuperar" | "borrar";

const VIGENCIA_MIN = 15;
const MAX_INTENTOS = 5;
const ESPERA_SEG = 60;
const MAX_POR_EMAIL_HORA = 5;
const MAX_POR_IP_HORA = 20;

/** 6 dígitos al azar, sin sesgo (se descartan los valores que lo causarían). */
export function generarCodigo() {
  const LIMITE = 4_294_000_000; // múltiplo de 1.000.000 bajo 2^32
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n);
  while (n[0] >= LIMITE);
  return String(n[0] % 1_000_000).padStart(6, "0");
}

async function huella(email: string, proposito: Proposito, codigo: string) {
  const clave = await crypto.subtle.importKey(
    "raw",
    secreto(),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign(
    "HMAC",
    clave,
    new TextEncoder().encode(`${proposito}:${email}:${codigo}`),
  );
  return Array.from(new Uint8Array(firma), (b) => b.toString(16).padStart(2, "0")).join("");
}

function igualesTiempoConstante(a: string, b: string) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

const TEXTOS: Record<Proposito, { asunto: string; para: string }> = {
  verificar: { asunto: "confirma tu correo", para: "confirmar tu correo en MyBestVersion" },
  recuperar: { asunto: "crea tu contraseña", para: "crear una contraseña nueva en MyBestVersion" },
  borrar: { asunto: "borrar tu cuenta", para: "BORRAR tu cuenta de MyBestVersion y todos sus datos" },
};

function plantilla(codigo: string, proposito: Proposito) {
  const t = TEXTOS[proposito];
  const texto =
    `Tu código para ${t.para} es: ${codigo}\n\n` +
    `Vence en ${VIGENCIA_MIN} minutos. Si no lo pediste tú, ignora este correo: ` +
    `nadie puede entrar a tu cuenta sin este código.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f6;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:440px;background:#ffffff;border-radius:14px" cellpadding="0" cellspacing="0"><tr><td style="padding:28px">
<p style="margin:0 0 6px;color:#111;font-size:20px;font-weight:700">MyBestVersion</p>
<p style="margin:0 0 20px;color:#444;font-size:15px;line-height:21px">Tu código para ${t.para}:</p>
<p style="margin:0 0 20px;color:#111;font-size:34px;font-weight:700;letter-spacing:8px">${codigo}</p>
<p style="margin:0;color:#666;font-size:13px;line-height:19px">Vence en ${VIGENCIA_MIN} minutos. Si no lo pediste tú, ignora este correo: nadie puede entrar a tu cuenta sin este código.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { asunto: `${codigo} es tu código para ${t.asunto}`, texto, html };
}

/** Segundos que faltan para poder mandar otro correo (0 = se puede ya). */
async function esperaParaEnviar(email: string, ip: string) {
  const filas = (await sql()`
    select
      count(*) filter (where email = ${email})::int as por_email,
      count(*) filter (where ip = ${ip} and ${ip} <> '')::int as por_ip,
      -- segundos desde el último correo a esta dirección
      floor(coalesce(min(extract(epoch from now() - creado_en))
        filter (where email = ${email}), 3600))::int as hace_seg
    from envios_codigo
    where creado_en > now() - interval '1 hour' and (email = ${email} or ip = ${ip})
  `) as { por_email: number; por_ip: number; hace_seg: number }[];
  const f = filas[0];
  if (!f) return 0;
  if (f.por_email >= MAX_POR_EMAIL_HORA || f.por_ip >= MAX_POR_IP_HORA) return 60 * 15;
  return f.hace_seg < ESPERA_SEG ? ESPERA_SEG - f.hace_seg : 0;
}

/**
 * Crea un código nuevo (anula el anterior del mismo tipo) y lo manda por
 * correo. Devuelve { espera } si hay que aguardar antes de mandar otro.
 * Lanza ErrorCorreo si el proveedor de correo falla.
 */
export async function enviarCodigo(
  email: string,
  proposito: Proposito,
  ip: string,
): Promise<{ enviado: true } | { enviado: false; espera: number }> {
  const espera = await esperaParaEnviar(email, ip);
  if (espera > 0) return { enviado: false, espera };

  const codigo = generarCodigo();
  await sql()`
    insert into codigos_email (email, proposito, codigo_hash, expira_en)
    values (${email}, ${proposito}, ${await huella(email, proposito, codigo)},
            now() + make_interval(mins => ${VIGENCIA_MIN}))
    on conflict (email, proposito) do update
      set codigo_hash = excluded.codigo_hash, expira_en = excluded.expira_en,
          intentos = 0, creado_en = now()
  `;
  await sql()`insert into envios_codigo (email, ip) values (${email}, ${ip})`;
  await sql()`delete from envios_codigo where creado_en < now() - interval '1 day'`;
  await sql()`delete from codigos_email where expira_en < now() - interval '1 day'`;

  await enviarCorreo({ para: email, ...plantilla(codigo, proposito) });
  return { enviado: true };
}

/** ¿El código es correcto y vigente? Si lo es, se gasta (sirve una vez). */
export async function comprobarCodigo(email: string, proposito: Proposito, codigo: unknown) {
  const limpio = typeof codigo === "string" ? codigo.replace(/\D/g, "") : "";
  if (limpio.length !== 6) return false;
  // Cada intento cuenta, acierte o no: así nadie prueba el millón de códigos
  const filas = (await sql()`
    update codigos_email set intentos = intentos + 1
    where email = ${email} and proposito = ${proposito}
      and expira_en > now() and intentos < ${MAX_INTENTOS}
    returning codigo_hash
  `) as { codigo_hash: string }[];
  if (!filas[0]) return false;
  if (!igualesTiempoConstante(filas[0].codigo_hash, await huella(email, proposito, limpio))) {
    return false;
  }
  await sql()`delete from codigos_email where email = ${email} and proposito = ${proposito}`;
  return true;
}

export const mensajeCodigoMalo = "El código no es correcto o ya venció. Pide uno nuevo.";
export const mensajeEspera = (seg: number) =>
  seg >= 120
    ? "Pediste muchos códigos. Espera un rato y vuelve a probar."
    : `Espera ${seg} segundos antes de pedir otro código.`;
