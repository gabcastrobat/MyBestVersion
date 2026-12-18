import {
  cerrarSesiones,
  crearToken,
  ipDe,
  noAutorizado,
  usuarioDe,
} from "../../../src/server/auth";
import { json } from "../../../src/server/http";
import { anotarEvento } from "../../../src/server/legal";

// POST /api/auth/sesiones → { token, usuario }
// "Cerrar sesión en todos los dispositivos" (ej: perdiste el celular o viste
// un inicio de sesión que no fue tuyo). Todos los tokens emitidos hasta
// ahora dejan de valer; ESTE dispositivo recibe uno nuevo y sigue adentro.
// Sirve también para las cuentas de Google, que no tienen contraseña que cambiar.
export async function POST(request: Request) {
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  const nuevo = await cerrarSesiones(usuario.id);
  await anotarEvento(usuario.id, "sesiones_cerradas", ipDe(request));
  return json({ token: await crearToken(nuevo), usuario: nuevo });
}
