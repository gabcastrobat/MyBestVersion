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
