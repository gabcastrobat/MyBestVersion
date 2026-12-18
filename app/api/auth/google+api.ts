import { error, ipDe, publico, respuestaSesion } from "../../../src/server/auth";
import { sql } from "../../../src/server/db";
import { clientesGoogle, verificarTokenGoogle } from "../../../src/server/google";
import { anotarEvento } from "../../../src/server/legal";

type Fila = {
  id: string;
  email: string;
  nombre: string;
  password_hash: string | null;
  email_verificado: boolean;
  google_sub: string | null;
};

// POST /api/auth/google  { idToken } → { token, usuario }
// Entra con Google. Si ya tenías cuenta con ese correo, se vinculan (Google
// garantiza que el correo es tuyo); si no, se crea una sin contraseña.
export async function POST(request: Request) {
  const entro = async (f: Fila, evento: string, status = 200) => {
    await anotarEvento(f.id, evento, ipDe(request));
    return respuestaSesion(publico(f), status);
  };
  const audiencias = clientesGoogle();
  if (!audiencias.length) {
    return error("El servidor no tiene configurado el inicio con Google (falta GOOGLE_CLIENT_IDS).", 503);
  }
  const body = (await request.json().catch(() => null)) as { idToken?: unknown } | null;

  let g;
  try {
    g = await verificarTokenGoogle(body?.idToken, audiencias);
  } catch (e) {
    console.warn("Token de Google rechazado:", e instanceof Error ? e.message : e);
    return error("No se pudo comprobar tu cuenta de Google. Vuelve a intentarlo.", 401);
  }

  // 1) Ya entró antes con esta cuenta de Google
  let filas = (await sql()`
    select id, email, nombre, password_hash, email_verificado, google_sub
    from usuarios where google_sub = ${g.sub}
  `) as Fila[];
  if (filas[0]) return entro(filas[0], "login_google");

  // 2) Hay una cuenta con ese correo: se vincula. Si esa cuenta NO estaba
  //    confirmada, su contraseña la puso alguien que nunca probó tener el
  //    correo (podría no ser la misma persona): se descarta.
  filas = (await sql()`
    update usuarios
    set google_sub = ${g.sub},
        password_hash = case when email_verificado then password_hash else null end,
        nombre = case when nombre = '' then ${g.nombre} else nombre end,
        email_verificado = true
    where lower(email) = ${g.email} and google_sub is null
    returning id, email, nombre, password_hash, email_verificado, google_sub
  `) as Fila[];
  if (filas[0]) return entro(filas[0], "login_google");

  // 3) Cuenta nueva, sin contraseña
  filas = (await sql()`
    insert into usuarios (email, nombre, password_hash, email_verificado, google_sub)
    values (${g.email}, ${g.nombre}, null, true, ${g.sub})
    on conflict do nothing
    returning id, email, nombre, password_hash, email_verificado, google_sub
  `) as Fila[];
  // La autorización de datos se pide en la app antes de sincronizar nada
  // (PantallaAutorizacion): Google no la da por nosotros.
  if (filas[0]) return entro(filas[0], "registro", 201);

  // El correo ya está vinculado a OTRA cuenta de Google
  return error("Ese correo ya está vinculado a otra cuenta de Google.", 409);
}
