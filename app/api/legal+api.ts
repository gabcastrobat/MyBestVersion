import { error, ipDe, noAutorizado, usuarioDe } from "../../src/server/auth";
import { json } from "../../src/server/http";
import {
  anotarEvento,
  autorizacionesDe,
  eventosDe,
  registrarAutorizacion,
} from "../../src/server/legal";
import { autorizacionVigente, POLITICA_VERSION } from "../../src/utils/legal.js";

// Derechos del titular (art. 8 Ley 1581): conocer qué autorizó, cuándo, y
// cambiarlo. También la actividad de la cuenta, para notar accesos ajenos.
//
//   GET  /api/legal → { politica, autorizaciones, vigentes: { tratamiento, sensibles }, eventos }
//   POST /api/legal { tipo, otorgada } → igual que GET, ya actualizado
//
// Retirar la autorización de "tratamiento" no se hace aquí: sin ella no se
// puede tener cuenta, así que equivale a borrar la cuenta (DELETE
// /api/auth/cuenta), que suprime todo. "sensibles" se puede dar y quitar
// cuando quieras; al quitarla se borran de la nube en el acto.

async function estado(usuarioId: string) {
  const autorizaciones = await autorizacionesDe(usuarioId);
  return {
    politica: POLITICA_VERSION,
    autorizaciones,
    vigentes: {
      tratamiento: autorizacionVigente(autorizaciones, "tratamiento"),
      sensibles: autorizacionVigente(autorizaciones, "sensibles"),
    },
    eventos: await eventosDe(usuarioId),
  };
}

export async function GET(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  return json(await estado(usuario.id));
}

export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  const body = (await request.json().catch(() => null)) as
    | { tipo?: unknown; otorgada?: unknown; edad?: unknown }
    | null;
  const tipo = body?.tipo;
  if (tipo !== "tratamiento" && tipo !== "sensibles") return error("Autorización desconocida.", 400);
  if (typeof body?.otorgada !== "boolean") return error("Falta la decisión (otorgada).", 400);

  if (tipo === "tratamiento") {
    if (!body.otorgada) {
      return error(
        "Sin esta autorización no se puede tener cuenta. Para retirarla, borra tu cuenta: se suprimen todos tus datos.",
        400,
      );
    }
    // Las cuentas creadas con Google confirman aquí su edad
    if (body.edad !== true) return error("Confirma que tienes 18 años o más.", 400);
  }

  const ip = ipDe(request);
  await registrarAutorizacion(usuario.id, tipo, body.otorgada, ip);
  await anotarEvento(usuario.id, "autorizacion", ip);
  return json(await estado(usuario.id));
}
