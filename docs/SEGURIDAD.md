# Protocolos de seguridad y protección de datos

MyBestVersion trata datos personales de personas en Colombia, así que le aplica la
**Ley 1581 de 2012** (habeas data) y su reglamento, el **Decreto 1377 de 2013**
(hoy compilado en el **Decreto 1074 de 2015**). Este documento dice qué hace la app
para cumplirla y qué tiene que hacer el Responsable (tú) cuando pasa algo.

> No es asesoría legal. Es la implementación técnica de la ley. Antes de publicar en
> la tienda, que un abogado le eche un ojo a `public/privacidad.html`.

---

## 0. Antes de publicar (pendientes del Responsable)

- [ ] Completar los datos marcados en **naranja** en `public/privacidad.html`
      (nombre o razón social, C.C./NIT, ciudad, dirección, correo, teléfono).
      Mientras sigan ahí, la política no cumple el art. 13 del Decreto 1377.
- [ ] Poner `EXPO_PUBLIC_CORREO_DATOS` en EAS (visibilidad *plain text*: va dentro de
      la app). Es el botón «Hacer una consulta o un reclamo». Usa un correo dedicado.
- [ ] **Activar la facturación del proyecto de Gemini.** En el nivel gratuito, Google
      puede hacer revisar por personas lo enviado (fotos de comida y de la cara). Con
      facturación activa no lo usa para mejorar sus productos. Ver
      [términos de la API de Gemini](https://ai.google.dev/gemini-api/terms).
- [ ] En Google Play → *Seguridad de los datos*: declarar salud, fotos y correo, y
      poner como URL de borrado de cuenta
      `https://mybestversion.expo.app/privacidad.html#borrar-cuenta`.
- [ ] Revisar si te toca inscribir la base en el **RNBD** de la SIC (sección 7).

## 1. Mapa de cumplimiento

| Exigencia | Norma | Dónde está |
| --- | --- | --- |
| Autorización previa, expresa e informada | Ley 1581 art. 9; Dec. 1377 art. 7 | Registro (`PantallaCuenta.jsx`) y compuerta (`PantallaAutorizacion.jsx`). Casillas sin marcar. El servidor no crea la cuenta sin `acepta` (`registro+api.ts`) |
| Conservar prueba de la autorización | Ley 1581 art. 17 lit. b; Dec. 1377 art. 8 | Tabla `autorizaciones`: una fila por decisión, con versión de la política, medio, IP y fecha. Nunca se edita |
| Informar finalidad, derechos y responsable | Ley 1581 art. 12 | Resumen en la compuerta + `public/privacidad.html` |
| Datos sensibles: explícita y facultativa | Ley 1581 art. 5 y 6; Dec. 1377 art. 6 | Autorización `sensibles` aparte y opcional. Sin ella, `comida` y `bitacoras` no suben (`almacen.js`, `sync+api.ts`) y la IA de fotos responde 403 |
| No condicionar el servicio a datos sensibles | Dec. 1377 art. 6 | Todo funciona sin `sensibles`; solo se apagan la sync de esas dos claves y la IA de fotos |
| Revocar y suprimir | Ley 1581 art. 8 lit. e | Retirar `sensibles` borra esas filas de la nube al instante (`suprimirSensibles`). Borrar la cuenta suprime todo en cascada |
| Conocer y acceder gratis | Ley 1581 art. 8 lit. a y f | «Exportar mis datos» + Privacidad y seguridad |
| Transferencia internacional | Ley 1581 art. 26 lit. a | Autorización expresa en la casilla de la política; proveedores listados en la sección 4 de la política |
| Menores | Ley 1581 art. 7 | Casilla «Tengo 18 años o más» (registro y compuerta) |
| Política con contenido mínimo | Dec. 1377 art. 13 | `public/privacidad.html` (secciones 1 a 13) |
| Cambios sustanciales: nueva autorización | Dec. 1377 art. 5 | Subir `POLITICA_VERSION` en `src/utils/legal.js` (sección 5) |
| Seguridad de la información | Ley 1581 art. 4 lit. g; art. 17 lit. d | Sección 2 |
| Avisar incidentes a la SIC | Ley 1581 art. 17 lit. n | Sección 3 |

## 2. Controles de seguridad

**Cuenta y sesión** (`src/server/auth.ts`, `codigos.ts`, `passwords.ts`)
- Contraseñas: PBKDF2-SHA-256, 100.000 iteraciones, sal de 16 bytes, comparación en
  tiempo constante. Mínimo 12 caracteres, sin comunes ni secuencias, revisadas
  contra Have I Been Pwned (k-anonimato: solo viajan 5 caracteres del SHA-1).
- Límite de intentos: 8 por correo y 30 por IP cada 15 minutos (login, verificar y
  restablecer).
- Códigos al correo: 6 dígitos sin sesgo, guardados como HMAC, 15 min, 5 intentos,
  60 s entre envíos, 5 por hora a un correo y 20 por hora desde una IP.
- Las respuestas no revelan si un correo tiene cuenta.
- JWT HS256 de 180 días. Deja de valer al cambiar la contraseña o con «Cerrar sesión
  en los otros dispositivos» (`usuarios.sesiones_desde`, `POST /api/auth/sesiones`).
- En el teléfono el token vive en `expo-secure-store` (Keystore). Bloqueo opcional
  con huella (`BloqueoApp`), que también protege la compuerta de autorización.

**Servidor**
- Todas las respuestas JSON de la API llevan `Cache-Control: no-store`,
  `X-Content-Type-Options: nosniff` y `Referrer-Policy: no-referrer`
  (`src/server/http.ts`). La única excepción es `/api/tienda/buscar`, que es
  pública, no lleva datos personales y se cachea a propósito.
- Refresh token de Google cifrado con AES-GCM (`src/server/cifrado.ts`).
- Topes diarios de IA por persona; las fotos no se guardan.
- Actividad de la cuenta (`eventos_cuenta`) visible para la persona, con la IP
  recortada (`181.52.x.x`), 90 días.

**Repositorio**
- `gitleaks` en cada push y PR (`.github/workflows/secretos.yml`). El repo es
  público: nunca subir `.env*`, `google-services.json` ni datos del Responsable que
  no deban ser públicos.

## 3. Protocolo de respuesta a incidentes

Un incidente es cualquier pérdida, robo, acceso no autorizado o filtración que
afecte datos personales: una clave en un commit, la base expuesta, una cuenta de
proveedor comprometida o un bug que muestre datos de una persona a otra.

**1. Contener (la primera hora)**

| Qué se filtró | Qué hacer |
| --- | --- |
| `JWT_SECRET` | Cambiarlo en EAS y `npm run api:deploy`. **Invalida todas las sesiones** y los códigos pendientes: todos vuelven a entrar |
| `DATABASE_URL` | Neon → *Reset password* del rol, nueva cadena en EAS, redesplegar. Revisar los logs de Neon |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google Cloud → rotar el secreto del cliente, actualizar EAS, redesplegar |
| `GOOGLE_TOKENS_KEY` | Rotarla deja inservibles los permisos guardados: borrar `google_calendario` y `google_eventos` (todos reconectan) y revocar desde Google Cloud |
| `GEMINI_API_KEY`, `RESEND_API_KEY`, `BREVO_API_KEY` | Revocar en el proveedor, crear otra, actualizar EAS, redesplegar |
| Bug que expone datos | Revertir el despliegue (`eas deploy` de la versión anterior) o apagar la ruta |

**2. Evaluar (primeras 48 horas):** qué datos, de cuántas personas, desde cuándo,
si había datos sensibles y si los datos realmente salieron. Anotar todo con fecha y
hora.

**3. Notificar**
- **A la SIC: dentro de los 15 días hábiles** siguientes a detectar el incidente y
  ponerlo en conocimiento de quien lo atiende. Si la base está inscrita en el RNBD,
  se reporta por el módulo de incidentes del RNBD; si no, por los canales de la
  Superintendencia de Industria y Comercio.
- **A las personas afectadas:** por correo, con lo que pasó, qué datos, qué hiciste
  y qué deberían hacer (cambiar la contraseña, cerrar las otras sesiones).

**4. Cerrar:** corregir la causa, agregar una prueba que lo cubra y guardar el
registro del incidente (fecha, alcance, acciones, notificaciones): es la evidencia
de que actuaste con diligencia si la SIC pregunta.

## 4. Protocolo de consultas y reclamos

Entran por el correo de datos (`EXPO_PUBLIC_CORREO_DATOS`).

1. **Verificar identidad:** responder solo si el correo viene de la dirección de la
   cuenta. Si no, pedir que escriba desde esa dirección.
2. **Clasificar y anotar la fecha de recibo:**
   - *Consulta* (qué datos hay, cómo se usan): máximo **10 días hábiles**,
     prorrogable **5** avisando el motivo.
   - *Reclamo* (corregir, suprimir, revocar, incumplimiento): máximo **15 días
     hábiles** desde el día siguiente al recibo, prorrogable **8** avisando el
     motivo. Si está incompleto, pedir lo que falta dentro de los 5 días; a los 2
     meses sin respuesta se entiende desistido.
3. **Resolver.** Casi todo lo puede hacer la persona sola en la app (exportar,
   editar, retirar `sensibles`, borrar la cuenta). Borrado manual cuando no tiene la app:
   ```sql
   -- Neon → SQL Editor. Primero mira qué hay:
   select id, email, creado_en from usuarios where lower(email) = 'persona@correo.com';
   -- Borra la cuenta y, en cascada, datos, autorizaciones, actividad, uso de IA y Google:
   delete from usuarios where lower(email) = 'persona@correo.com';
   delete from intentos_login where email = 'persona@correo.com';
   delete from codigos_email where email = 'persona@correo.com';
   delete from envios_codigo where email = 'persona@correo.com';
   ```
   Si tenía Google Calendar conectado, el permiso en Google se revoca solo al borrar
   desde la app. A mano, pídele que lo quite en myaccount.google.com/permissions.
4. **Prueba de autorización:** si la piden, se saca de la tabla:
   ```sql
   select tipo, otorgada, version, medio, creado_en from autorizaciones
   where usuario_id = (select id from usuarios where lower(email) = 'persona@correo.com')
   order by creado_en;
   ```
5. **Responder por escrito** y guardar la respuesta. Si el RNBD te aplica, los
   reclamos se reportan cada semestre (primeros 15 días hábiles de febrero y agosto).

## 5. Protocolo de cambio de política

1. Editar `public/privacidad.html` y cambiar la versión y la fecha de arriba.
2. Si el cambio es **sustancial** (nueva finalidad, nuevo proveedor o país, nuevos
   datos), subir `POLITICA_VERSION` en `src/utils/legal.js` a la misma fecha.
   Todas las cuentas verán «Actualizamos la política de datos» y no sincronizarán
   hasta aceptar.
3. Si es un arreglo de redacción, cambiar solo la fecha de la página.
4. Desplegar en el orden de la sección 6.

## 6. Orden de despliegue

Cuando un cambio toca la base y el servidor:

1. `npm run db:migrar`: crea `autorizaciones`, `eventos_cuenta` y
   `usuarios.sesiones_desde`. **Va primero:** el servidor nuevo lee
   `sesiones_desde` en cada petición y falla sin esa columna.
2. `npm run app:update` (OTA): la app ya trae la compuerta de autorización.
3. `npm run api:deploy`: el servidor empieza a exigir la autorización.

Si el servidor sale antes que la app, las apps viejas ven «acepta la Política de
Tratamiento de Datos» al sincronizar hasta que les llega la actualización. No se
pierde nada: los cambios quedan pendientes en el teléfono.

## 7. Registro Nacional de Bases de Datos (RNBD)

Según el Decreto 090 de 2018, inscribir las bases en el RNBD de la SIC es obligatorio
para sociedades y entidades sin ánimo de lucro con activos totales de más de 100.000
UVT, y para las personas jurídicas de naturaleza pública. Una persona natural que
publica la app normalmente no está obligada, pero **confírmalo en la Circular Única
vigente de la SIC** antes de constituir una empresa o de crecer. Aunque no te toque
inscribirla, el resto de la ley (autorización, política, derechos, seguridad,
incidentes) aplica igual.

## 8. Pruebas

`npm run test:legal` prueba las reglas de autorización, la vigencia de los tokens,
las claves sensibles y el servidor de autorizaciones contra una base en memoria.
