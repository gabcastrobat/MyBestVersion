-- Esquema de MyBestVersion en Neon (Postgres).
-- Se aplica con: node scripts/migrar.mjs   (es idempotente: se puede repetir)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Cuentas. La contraseña nunca se guarda: solo su hash PBKDF2 + sal.
CREATE TABLE IF NOT EXISTS usuarios (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  nombre        text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  creado_en     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_unico ON usuarios (lower(email));

-- Cada versión que se escribe recibe un número nuevo de esta secuencia.
-- Los dispositivos piden "todo lo que cambió después de la versión N".
CREATE SEQUENCE IF NOT EXISTS datos_version_seq;

-- Datos de cada usuario, uno por "clave" del almacenamiento de la app
-- (gastos, alarmas, plan_mejora, armario_prendas, ...). `valor` es el
-- mismo JSON que la app guarda en el dispositivo; `null` = borrado.
CREATE TABLE IF NOT EXISTS datos_usuario (
  usuario_id     uuid   NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  clave          text   NOT NULL,
  valor          jsonb,
  version        bigint NOT NULL DEFAULT nextval('datos_version_seq'),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, clave)
);
CREATE INDEX IF NOT EXISTS datos_usuario_version ON datos_usuario (usuario_id, version);

-- Cuántos análisis de comida con IA hizo cada usuario por día. Cada análisis
-- cuesta cuota de la API key, así que hay un tope diario por persona.
CREATE TABLE IF NOT EXISTS uso_ia (
  usuario_id uuid    NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  fecha      date    NOT NULL,
  usos       integer NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, fecha)
);
-- Imágenes generadas con IA (probador de cortes): cuestan mucho más que un
-- análisis de texto, por eso llevan su propio tope diario (src/server/usoIa.ts).
ALTER TABLE uso_ia ADD COLUMN IF NOT EXISTS imagenes integer NOT NULL DEFAULT 0;

-- Al cambiar la contraseña se guarda el momento: los tokens emitidos ANTES
-- dejan de valer (se cierran las sesiones de los otros dispositivos).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS password_cambiado_en timestamptz;

-- Intentos de inicio de sesión fallidos, para frenar a quien prueba
-- contraseñas a la fuerza. Se cuentan por correo y por IP en una ventana
-- corta; las filas viejas se borran solas en cada intento fallido.
CREATE TABLE IF NOT EXISTS intentos_login (
  email     text        NOT NULL,
  ip        text        NOT NULL DEFAULT '',
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intentos_login_email ON intentos_login (email, creado_en);
CREATE INDEX IF NOT EXISTS intentos_login_ip ON intentos_login (ip, creado_en);

-- ─── Correos reales y Google ─────────────────────────────────────────────

-- ¿Ya se confirmó el correo con el código? Las cuentas que existían antes de
-- este cambio quedan confirmadas (la columna nace con DEFAULT true y
-- enseguida el default pasa a false para las cuentas nuevas). Repetir la
-- migración no cambia nada: la columna ya existe.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS email_verificado boolean NOT NULL DEFAULT true;
ALTER TABLE usuarios ALTER COLUMN email_verificado SET DEFAULT false;

-- Cuentas que entran con Google: el "sub" (id fijo de la cuenta de Google).
-- Pueden no tener contraseña.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS google_sub text;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_google_sub ON usuarios (google_sub)
  WHERE google_sub IS NOT NULL;
ALTER TABLE usuarios ALTER COLUMN password_hash DROP NOT NULL;

-- Códigos de 6 dígitos enviados al correo (confirmar, recuperar, borrar).
-- Solo se guarda un HMAC del código, nunca el código.
CREATE TABLE IF NOT EXISTS codigos_email (
  email       text        NOT NULL,
  proposito   text        NOT NULL,
  codigo_hash text        NOT NULL,
  intentos    integer     NOT NULL DEFAULT 0,
  expira_en   timestamptz NOT NULL,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (email, proposito)
);

-- Registro de correos enviados, para no dejar que nadie llene un buzón ajeno.
CREATE TABLE IF NOT EXISTS envios_codigo (
  email     text        NOT NULL,
  ip        text        NOT NULL DEFAULT '',
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS envios_codigo_email ON envios_codigo (email, creado_en);
CREATE INDEX IF NOT EXISTS envios_codigo_ip ON envios_codigo (ip, creado_en);

-- ─── Tareas → Google Calendar ─────────────────────────────────────────────

-- Cuenta de Google conectada para mandar las tareas con fecha a su propio
-- calendario "MyBestVersion" (permiso calendar.app.created: solo ese
-- calendario). El refresh token va cifrado con AES-GCM (src/server/cifrado.ts).
CREATE TABLE IF NOT EXISTS google_calendario (
  usuario_id          uuid PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  email               text        NOT NULL DEFAULT '',
  refresh_cifrado     text        NOT NULL,
  calendario_id       text,
  zona                text        NOT NULL DEFAULT 'America/Bogota',
  conectado_en        timestamptz NOT NULL DEFAULT now(),
  sincronizado_en     timestamptz,
  ultimo_error        text,
  -- Candado: mientras no venza, otra sincronización espera (no duplica)
  sincronizando_hasta timestamptz
);

-- Qué evento de Google corresponde a cada tarea, y cómo estaba la última
-- vez (huella), para tocar Google solo cuando algo cambió.
CREATE TABLE IF NOT EXISTS google_eventos (
  usuario_id uuid    NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tarea_id   text    NOT NULL,
  evento_id  text    NOT NULL,
  huella     text    NOT NULL,
  completada boolean NOT NULL DEFAULT false,
  fecha      text    NOT NULL DEFAULT '',
  PRIMARY KEY (usuario_id, tarea_id)
);

-- ─── Protección de datos (Ley 1581 de 2012) y seguridad de la cuenta ─────
-- Ver docs/SEGURIDAD.md y src/utils/legal.js.

-- Prueba de la autorización (art. 9 y art. 17 lit. b): cada vez que alguien
-- acepta o retira una autorización queda una fila NUEVA. Nunca se editan.
--   tipo: 'tratamiento' (obligatoria) | 'sensibles' (opcional: salud y diario)
--   version: versión de la Política de Tratamiento que vio la persona
CREATE TABLE IF NOT EXISTS autorizaciones (
  id         bigserial   PRIMARY KEY,
  usuario_id uuid        NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo       text        NOT NULL CHECK (tipo IN ('tratamiento', 'sensibles')),
  otorgada   boolean     NOT NULL,
  version    text        NOT NULL,
  medio      text        NOT NULL DEFAULT 'app',
  ip         text        NOT NULL DEFAULT '',
  creado_en  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS autorizaciones_usuario ON autorizaciones (usuario_id, creado_en);

-- "Cerrar sesión en todos los dispositivos": los tokens emitidos antes de
-- este momento dejan de valer (igual que al cambiar la contraseña, pero
-- sirve también para las cuentas que entran solo con Google).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sesiones_desde timestamptz;

-- Actividad de la cuenta (inicios de sesión, cambios de contraseña...) que
-- la persona ve en Privacidad y seguridad para notar accesos ajenos. Se
-- guarda 90 días (DIAS_EVENTOS) y se borra con la cuenta.
CREATE TABLE IF NOT EXISTS eventos_cuenta (
  id         bigserial   PRIMARY KEY,
  usuario_id uuid        NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo       text        NOT NULL,
  ip         text        NOT NULL DEFAULT '',
  creado_en  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eventos_cuenta_usuario ON eventos_cuenta (usuario_id, creado_en);
