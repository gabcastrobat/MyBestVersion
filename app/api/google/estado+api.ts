import { json } from "../../../src/server/http";
import { noAutorizado, usuarioDe } from "../../../src/server/auth";
import { borrarConexion, conexionDe } from "../../../src/server/googleCalendar";

// GET /api/google/estado → { conectado, email, ultimoError, sincronizadoEn }
export async function GET(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  const c = await conexionDe(usuario.id);
  return json({
    conectado: !!c,
    email: c?.email ?? null,
    ultimoError: c?.ultimo_error ?? null,
    sincronizadoEn: c?.sincronizado_en ?? null,
  });
}

// DELETE /api/google/estado → { ok }
// Desconecta: revoca el permiso en Google y olvida los eventos. El calendario
// "MyBestVersion" se queda en Google con lo que tenía (se puede borrar allá).
export async function DELETE(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  await borrarConexion(usuario.id);
  return json({ ok: true });
}
