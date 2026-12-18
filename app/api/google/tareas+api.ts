import { json } from "../../../src/server/http";
import { noAutorizado, usuarioDe } from "../../../src/server/auth";
import { sincronizarTareas } from "../../../src/server/googleCalendar";

// POST /api/google/tareas → { conectado, creados, actualizados, borrados, faltan, error? }
// La app lo llama después de subir la clave `tareas`. Si la cuenta no tiene
// Google conectado responde enseguida { conectado: false }.
export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  return json(await sincronizarTareas(usuario.id));
}
