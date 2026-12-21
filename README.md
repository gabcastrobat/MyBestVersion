# 📱 MyBestVersion

App de productividad personal (React Native + Expo SDK 54 + Expo Router).
Hábitos con recordatorios diarios, tareas, gastos y perfil, todo guardado en el
dispositivo con AsyncStorage.

## Módulos

| Tab      | Qué hace |
| -------- | -------- |
| Hoy      | Saludo con tu foto, personaje con el progreso del día y el cuy, tarjeta de racha, widgets de comida, agua y gasto, hábitos agrupados por mañana/tarde/noche y tareas |
| Racha    | Días seguidos avanzando en tus objetivos, mejor racha, próximo hito, últimas 4 semanas, recordatorios (racha en peligro / objetivos del día) y widgets de Android (desde Hoy o Más) |
| Más      | Menú con Mi día, Listas, Mi plan, Gym, Alarmas, Gastos y Perfil (las pestañas de la barra son Hoy, Hábitos, Tareas, Calendario y Más) |
| Hábitos  | Rutinas y hábitos ancla unificados: hora con recordatorio (opcional), versión mínima, días fijos (L–D) o meta de días por semana, mapa de los últimos 7 días y máx. 3 hábitos ancla; incluye la cola de metas por área y el historial |
| Mi día   | El guion del día con cosas cortas (tender la cama, desayunar...): rutina de todos los días + lo de solo hoy/mañana, agrupado por mañana/tarde/noche, con aviso opcional a la hora; ideas rápidas y una rutina base para arrancar (desde Más o Hoy) |
| Listas   | Listas de compras y de cosas para llevar: plantillas (mercado, gym, universidad, viaje), varios ítems con comas, desmarcar todo para reutilizarla y recordatorio único con fecha y hora (desde Más o Hoy) |
| Tareas   | Tareas con prioridad: tocar para completar, mantener para editar, deslizar para borrar; abajo, lo completado los últimos días |
| Calendario | Día / Semana / Agenda por horas con tareas, hábitos, Mi día y tus calendarios de **Google Calendar** (verlos, y mandar tus tareas con fecha a Google); Mes con eventos de Google, entrenos, enfoque, bitácoras, comidas y gastos, y el año en cuadritos (mapa de calor con días activos y mejor racha) |
| Gastos   | Tres pestañas. **Mi plata**: saldo disponible (con ojito para ocultarlo), total con bolsillos, accesos rápidos, bolsillos con meta opcional, cómo va el mes y últimos movimientos. **Gastos**: por día / semana / mes, gráfico por categoría, presupuesto mensual y barras de 6 meses. **Ingresos**: sueldo, ventas, regalos... por periodo |
| Enfoque  | Pomodoro: bloques de 15–60 min con descansos, ligados a una tarea si quieres; aviso al terminar y XP (desde Más) |
| Perfil   | Nombre, teléfono y foto; cuenta: sincronizar, cambiar contraseña, bloqueo con huella, exportar tus datos (JSON), cerrar sesión y borrar la cuenta |
| Mi plan  | Victorias rápidas, resumen de la semana con IA y revisión semanal (acceso desde Más) |
| Comida   | Estilo BitePal: calorías y macros con foto o texto (IA), agua, ayuno intermitente, peso, metas calculadas y el cuy como compañero (acceso desde Más) |
| Cortes de pelo | Selfie → la IA lee la forma de tu cara y tu tipo de pelo, recomienda cortes (y cuáles evitar) y arma un prompt con el corte para pegarlo en la app de Gemini junto con tu selfie (desde Más) |
| Personaje | Gamificación estilo Habitica: nivel, XP, oro, vida, tienda de recompensas propias y logros (desde Más o la tarjeta de Hoy) |

## Arquitectura

```
src/storage/*  →  src/hooks/use*.js  →  app/*.jsx
 (AsyncStorage)     (lógica + useFocusEffect)   (solo render)
```

Los hooks usan `useFocusEffect`, así que cada tab se refresca al volver a él.

### Cuentas y sincronización (Neon)

```
app/api/*+api.ts  →  src/server/*  →  Neon (Postgres)
   (EAS Hosting)      (solo servidor)
```

- **Cuentas**: `POST /api/auth/registro`, `POST /api/auth/login`, `GET /api/auth/yo`,
  `POST /api/auth/password` (`{actual, nueva}` → token nuevo) y
  `DELETE /api/auth/cuenta` (`{password}` o `{codigo}`: borra la cuenta y todos sus datos).
  `POST /api/resumen/semana` (`{datos}` → resumen con IA; ver abajo).
  Contraseñas con PBKDF2-SHA256 + sal; la sesión es un JWT (180 días) guardado
  con `expo-secure-store`. Sin sesión, la app muestra `PantallaCuenta`.
  Cambiar la contraseña invalida los tokens anteriores (`password_cambiado_en`).
  El login se bloquea 15 min tras 8 fallos por correo o 30 por IP (`intentos_login`).
- **Correos reales**: registrarse crea la cuenta sin confirmar y manda un código
  de 6 números (`codigos_email`); la sesión llega con `POST /api/auth/verificar`
  (`{email, codigo}`). Sin confirmar no hay token. `POST /api/auth/codigo`
  (`{email, proposito: "verificar" | "recuperar"}`) reenvía el código o inicia
  "olvidé mi contraseña", que termina en `POST /api/auth/restablecer`
  (`{email, codigo, nueva}`). Los códigos vencen a los 15 min, aguantan 5
  intentos y en la base solo queda su HMAC. Máx. 5 correos por hora por
  dirección (20 por IP) y 60 s entre uno y otro (`envios_codigo`). Los correos
  salen por Resend o Brevo (`src/server/correo.ts`).
- **Contraseñas seguras** (`src/utils/reglasPassword.js`, la misma regla en la app
  y en el servidor): mínimo 12 caracteres, sin obligar símbolos (guía NIST
  SP 800-63B); no puede ser de las más comunes, una secuencia, repetida ni
  armada con tu nombre o correo. El servidor además la busca en las contraseñas
  filtradas de Have I Been Pwned (solo viajan 5 caracteres de su hash SHA-1).
  La app muestra un medidor de fuerza (`MedidorPassword`).
- **Google**: `POST /api/auth/google` (`{idToken}`). La app saca el token con
  `@react-native-google-signin/google-signin` y el servidor comprueba la firma
  de Google, el client ID (`GOOGLE_CLIENT_IDS`) y que el correo esté verificado.
  Si ya había cuenta con ese correo se vinculan; si no, se crea una sin
  contraseña (puede crearla luego con el código del correo). Si una cuenta
  SIN confirmar tenía ese correo, su contraseña se descarta.
  Pruebas: `npm run test:auth`.
- **Datos**: los archivos de `src/storage` usan `src/sync/almacen.js` en vez de
  AsyncStorage. Escriben en el dispositivo (funciona sin internet) y marcan la
  clave como pendiente; `src/sync/motor.js` la sube a los 2 s y baja lo nuevo
  al abrir la app o volver a ella. Cada clave viaja entera; gana la última
  escritura que llega al servidor. La subida va en lotes de ~3,5 MB; el
  historial de actividades se parte por año (`actividades_2026`, ...) para que
  ninguna clave pase el límite de 4 MB del servidor.
- **Qué se sincroniza**: ver `CLAVES_SINCRONIZADAS` en `src/sync/almacen.js`.
  El entreno en curso, el caché del clima y los respaldos se quedan locales.
  Las **fotos** (perfil y prendas) siguen en el dispositivo: en el otro se ve
  la prenda sin foto y el perfil con la inicial. La foto de perfil vive en la
  clave local `perfil_foto`, que se borra al cerrar sesión.
- **Primer inicio de sesión en un dispositivo**: manda la nube; lo local que
  era distinto queda en `respaldo_local_<clave>` y lo que solo existía aquí se sube.
- **Cerrar sesión** (Perfil → Cuenta) sube lo pendiente y borra los datos del
  dispositivo; vuelven al iniciar sesión.

Esquema: `db/schema.sql` (`usuarios`, `datos_usuario`, `intentos_login`,
`codigos_email`, `envios_codigo`). Para aplicarlo (**obligatorio** tras
actualizar: agrega `email_verificado`, `google_sub`, `codigos_email` y
`envios_codigo`; las cuentas que ya existían quedan confirmadas):

```bash
npm run db:migrar
```

### Hábitos

Un hábito unifica lo que antes eran las rutinas y los hábitos ancla. Todo vive en
una sola clave (`plan_mejora`, ver `src/storage/plan.js`) y marcar un hábito
escribe siempre en `dias[fecha]`, sin estado que reiniciar cada día. La primera
vez que se abre la app tras la actualización se migra solo: las rutinas pasan a
hábitos conservando su id (y su recordatorio) y su racha se reconstruye desde el
historial. Quedan copias en `plan_mejora_backup_v1` y `rutinas_backup_v1`.

Frecuencia: `diasProgramados` (ej. `[1, 3, 5]` = lun, mié, vie; `null` = todos
los días) o `metaSemanal` (N veces por semana, cualquier día). Con días fijos
el recordatorio se programa solo esos días y la racha salta los días libres;
con meta semanal la racha se cuenta en semanas cumplidas.

### Plata: ingresos y bolsillos

```
src/billetera/calculo.js  →  src/storage/billetera.js  →  useBilletera  →  components/gastos/Tab*.jsx
 (JS puro, se prueba con        (clave "billetera",          (app/gastos.jsx arma las pestañas)
  npm run test:billetera)        se sincroniza)
```

- Los gastos siguen en `gastos`; ingresos, bolsillos y sus movimientos van en
  `billetera` (`{ base, ingresos, bolsillos, movimientos }`).
- **Disponible** = `base` + ingresos − gastos − plata en bolsillos. "Ajustar
  saldo" mueve `base` para que el disponible dé lo que tienes hoy (así los
  gastos viejos sin ingresos no te dejan en negativo).
- El saldo de cada bolsillo no se guarda: sale de sus movimientos (`guardar`
  suma, `sacar` resta). Borrar un bolsillo devuelve su plata al disponible.
  No se puede meter más de lo disponible ni sacar más de lo que tiene.
- **Pagar desde un bolsillo**: el gasto lleva `bolsilloId`; baja ese bolsillo y
  no el disponible. Al borrar el bolsillo sus gastos pasan al disponible, así
  que vuelve exactamente lo que le quedaba.
- **Gastos fijos** (`billetera.fijos`, lógica en `src/billetera/fijos.js`):
  cada mes, el día elegido (31 → último día en meses cortos), se registra solo
  como gasto con id `fijo-<id>-<YYYY-MM>` (el mismo en todos los celulares, no
  se duplica). Se pone al día hasta 12 meses atrás al abrir la app o Gastos.
  Aviso el día antes a las 9:00 a. m. (`fijo:<id>`,
  `src/storage/recordatoriosFijos.js`); se cancelan al cerrar sesión.
- El ojito (ocultar saldos) se guarda solo en el teléfono (`billetera_oculto`).
- `/gastos?tab=Gastos` abre directo esa pestaña (lo usa el widget de Hoy).

### Google Calendar (solo lectura)

Calendario → chip **Google Calendar** → pegar la «Dirección secreta en formato
iCal» del calendario (calendar.google.com en un computador → Configuración →
tu calendario → Integrar el calendario). Sirve cualquier link `.ics`
(Outlook, el horario de la universidad...).

- Lector en JS puro: `src/calendario/ics.js` (eventos con hora y de todo el
  día, zonas horarias, RRULE diaria/semanal/mensual/anual con COUNT, UNTIL,
  INTERVAL, BYDAY y BYMONTHDAY, EXDATE, RECURRENCE-ID y cancelados).
  Pruebas: `npm run test:ics`.
- `src/storage/calendariosExternos.js`: el link y los eventos ya leídos se
  guardan **solo en el teléfono** (`cal_externos`, `cal_externo:<id>`), no
  se sincronizan y se borran al cerrar sesión (`CLAVES_LOCALES_DE_CUENTA` y
  `PREFIJOS_LOCALES_DE_CUENTA` en `src/sync/almacen.js`).
- Se vuelve a descargar al abrir el calendario si pasaron más de 15 min; sin
  internet se ven los últimos eventos guardados.
- En la web no funciona: Google no permite leer ese link desde un navegador
  (CORS). En el celular sí.
- Los eventos de Google también salen en la vista **Mes** (un punto por
  calendario y la lista del día) y en **Hoy** (tarjeta "Agenda de hoy":
  lo que falta hoy o lo primero de mañana).

### Tareas → Google Calendar

Calendario → chip Google → **Conectar con Google**. Desde ahí cada tarea con
fecha se crea sola en un calendario aparte **"MyBestVersion"** del Google de
la persona: si se edita se actualiza, al completarla queda con ✓ y si se
borra (pendiente, de hoy en adelante) se borra. Las completadas que la app
limpia cada día y las de días pasados se quedan en Google.

- Permiso mínimo: `calendar.app.created` (la app solo puede tocar el
  calendario que ella misma creó; no ve el principal).
- Flujo: `POST /api/google/iniciar` → pantalla de Google (con
  `expo-web-browser`, ya está en el APK) → `GET /api/google/callback` guarda el
  refresh token **cifrado** (AES-GCM, `src/server/cifrado.ts`) y vuelve con
  `mybestversion://google-conectado`.
- Cuándo se sincroniza: después de que la clave `tareas` sube a la nube
  (`src/sync/motor.js` llama `POST /api/google/tareas`), así que sirve sin
  internet (se manda al volver) y desde cualquier celular. Lógica pura y
  probada en `src/server/planGoogle.ts`; `npm run test:google` prueba también
  el ejecutor contra un Google y un Neon falsos.
- Tablas: `google_calendario` y `google_eventos` (`npm run db:migrar`).

**Configurar Google Cloud (una vez):**
1. [console.cloud.google.com](https://console.cloud.google.com) → el proyecto
   del inicio con Google → *APIs y servicios* → *Biblioteca* → activar
   **Google Calendar API**.
2. *Credenciales* → el client OAuth tipo **Web** → *URIs de redireccionamiento
   autorizados* → `https://mybestversion.expo.app/api/google/callback`.
   Copia el **secreto del cliente**.
3. *Pantalla de consentimiento / Google Auth Platform* → *Acceso a datos* →
   agregar el scope `.../auth/calendar.app.created`. En *Público*, estado
   **En producción** (en "Prueba" Google vence el permiso a los 7 días). Al
   conectar saldrá "Google no verificó esta app" → *Avanzada* → *Ir a
   MyBestVersion* (normal en una app personal sin verificar).
4. Variables en EAS (entorno production):
   `eas env:create --environment production --name GOOGLE_OAUTH_CLIENT_SECRET --value "…" --visibility sensitive`,
   lo mismo para `GOOGLE_OAUTH_CLIENT_ID` (o deja que use `GOOGLE_CLIENT_IDS`)
   y `GOOGLE_TOKENS_KEY`. Ojo: **sensitive, no secret**: EAS Hosting no
   sube las variables `secret` al servidor y las rutas `/api` no las verían.
5. `npm run db:migrar`, `npm run api:deploy` y `npm run app:update -- "…"`.

### Mi día y Listas

Van aparte de Tareas y Hábitos: no dan XP ni llevan racha.

- **Mi día** (`mi_dia`, `src/storage/miDia.js`): `rutina` (se repite cada día),
  `extras[fecha]` (solo ese día) y `hechos[fecha]`. Igual que los hábitos, marcar
  escribe por fecha: no hay reset a medianoche. Se guardan 30 días hacia atrás.
  `hora` ubica el ítem en el día; `avisar` además manda notificación.
- **Listas** (`listas`, `src/storage/listas.js`): `tipo` compras o llevar, ítems
  marcables y `recordatorio` (ISO) para un aviso único.
- **Avisos** (`src/storage/recordatoriosOrganizar.js`): Mi día programa un aviso
  DATE por ítem y por día para los próximos 7 días (`midia:<id>:<fecha>`) y se
  salta los días en que ya está marcado, así no suena lo que ya hiciste. Las
  listas usan `lista:<id>` (DATE, el texto dice lo que falta). Se rehacen al cambiar algo, al abrir la app y al llegar datos de
  otro dispositivo; se borran al cerrar sesión.

### Racha, recordatorios y widgets

```
src/racha/calculo.js  →  src/storage/racha.js  →  useRacha / TarjetaRacha / app/racha.jsx
 (JS puro, se prueba      (lee plan, historial     src/storage/recordatoriosRacha.js
  con npm run test:racha)   y tareas; no escribe)  src/widgets/* (Android)
```

- **Racha general**: días seguidos en los que marcaste un hábito (completo o
  mínimo), completaste una tarea, terminaste un entreno o un bloque de
  enfoque. Hoy no la rompe hasta medianoche. Es distinta a la racha de cada
  hábito (`racha()` en `storage/plan.js`).
- **Recordatorios** (`racha:<fecha>` y `objetivos:<fecha>`, ajustes locales en
  `racha_recordatorios`): "racha en peligro" por la noche (prendido por
  defecto, 8:00 PM; no suena si ese día ya sumaste) y "objetivos del día" por
  la mañana (apagado por defecto). Avisos DATE para los próximos 7 días, como
  la bitácora. Se rehacen al marcar algo, al volver a la app y al llegar
  datos de otro dispositivo (`src/racha/refrescar.js`, que escucha las
  escrituras de `almacen`); se borran al cerrar sesión.
- **Widgets de Android** (`react-native-android-widget`): `RachaWidget` (2×2)
  y `HoyWidget` (4×2, redimensionable: racha, avance de hoy y lo pendiente).
  Se configuran en `app.json` (plugin) y se registran en `index.js`, que
  ahora es el `main` de la app. Android los refresca cada 30 min y la app los
  redibuja al instante cuando cambia algo. Con bloqueo con huella el widget
  Hoy oculta los nombres (y entonces no se marca desde ahí).
  **Marcar desde el widget**: tocar un pendiente del widget Hoy lo marca sin
  abrir la app (`src/widgets/acciones.js`, `clickAction: "MARCAR"`). Usa las
  mismas funciones que la app (XP, oro, jefe, historial, racha), solo marca
  (si ya estaba hecho no lo desmarca), cancela el aviso de "racha en
  peligro" y avisa a la app si está abierta (`sync/cambiosExternos.js`).
  Con la app cerrada sube a la nube ahí mismo (hasta 15 s); si no hay
  internet, queda pendiente y sube al abrir la app. Pruebas del árbol del
  widget con la librería real: `npm run test:widgets`.
  `src/widgets/disenos.jsx` lleva `"use no memo"`:
  el React Compiler rompe los widgets. **Requieren recompilar el APK**; en
  un APK viejo la app funciona igual, solo sin widgets.
- Los widgets de iPhone necesitarían `expo-widgets`, que es de SDK 55+.

### Gamificación (estilo Habitica)

```
src/juego/reglas.js, logros.js   →  src/storage/personaje.js  →  usePersonaje
   (reglas puras, se prueban         (aplica, guarda en cola,      + AvisosJuego
    con npm run test:juego)           avisa con escucharJuego)       (toast global)
```

- **Ganar**: hábito (+10 XP / +5 oro, mínimo la mitad, bono por racha hasta +50 %),
  tareas según prioridad, comidas (hasta 6 al día), meta de agua, ayuno cumplido, peso,
  victorias rápidas y bitácoras (+8 XP / +4 oro).
  Cada premio se guarda con una clave `tipo:id:fecha`: desmarcar lo devuelve exacto
  y no se puede cobrar dos veces. Tope diario (`TOPE_DIARIO`): 10 tareas,
  5 victorias, 1 bitácora y 6 bloques de enfoque con premio; pasado el tope se
  marcan igual, sin XP.
- **Jefe semanal** (`src/juego/jefe.js`): cada lunes llega uno (rota entre 7)
  con 200 + 20 × nivel de vida. Cada punto de XP ganado le quita uno; vencerlo
  da +50 XP y +30 oro. Si se escapa no se pierde nada. Desmarcar algo le
  devuelve la vida mientras siga en pie.
- **Perder**: al abrir la app en un día nuevo (`storage/cierreDiario.js`) cada hábito
  **diario** no cumplido quita 5 de vida (7 si es ancla). Máx. 7 días hacia atrás.
  Vida en 0 = muerte suave: conservas el nivel, pierdes la mitad del oro y la XP del nivel.
  Comer nunca quita vida.
- **Gastar**: tienda con recompensas propias + poción de vida.

### Comida (estilo BitePal) e IA

- Todo en la clave `comida` (`src/storage/comida.js`); las fotos NO se guardan.
- Cuota diaria por usuario según la hora de Colombia (`src/server/usoIa.ts`,
  compartida con el resumen semanal y el análisis de rostro); solo cuentan los
  usos que salieron bien. El uso se **reserva antes** de llamar a Gemini (una
  sola consulta que suma 1 solo si queda cupo) y se devuelve si la IA falla:
  así varios pedidos a la vez no pueden pasarse del tope.
- **Resumen semanal** (Mi plan): la app arma los números de los últimos 7 días
  (`src/resumen/semana.js`: hábitos hechos vs meta, tareas, enfoque, comida,
  agua, gastos vs la semana anterior, ánimo, jefe) y `POST /api/resumen/semana`
  le pide a Gemini un titular, logros, qué ajustar y un plan de 3 pasos. El
  texto de las bitácoras nunca sale del teléfono. Se guardan los últimos 8
  (`resumenes_semana`).
- La foto se reduce a 768 px y va a `POST /api/comida/analizar`, que llama a Gemini
  con la clave del servidor (`src/server/gemini.ts`) y devuelve alimentos con
  calorías y macros. La app nunca ve la API key. Todo se puede corregir antes de guardar.
- Variables nuevas: `GEMINI_API_KEY` (gratis en https://aistudio.google.com/apikey)
  y `GEMINI_MODEL` opcional. En producción:

```bash
eas env:set --name GEMINI_API_KEY --value "<tu clave>" --environment production --visibility sensitive
npm run api:deploy
```

¿La IA no analiza? Abre `https://mybestversion.expo.app/api/comida/estado` en el
navegador (`app/api/comida/estado+api.ts`): dice si falta la clave, si la clave o
el modelo fallan y si falta la tabla `uso_ia` (`npm run db:migrar`). No gasta cuota
ni muestra secretos.

### Cortes de pelo (probador con IA)

Pantalla `app/cortes.jsx` (desde Más → Cuerpo).

1. **Selfie** (cámara frontal o galería). Se reduce a 1024 px (`src/cortes/ia.js`).
2. `POST /api/cortes/analizar` (`src/server/cortes.ts → analizarRostro`): Gemini
   (el mismo `GEMINI_MODEL` de la comida) devuelve la forma del rostro (ovalado,
   redondo, cuadrado, rectangular, corazón, diamante, triangular), rasgos, tipo de
   pelo, 5 cortes recomendados con el porqué y un `detalle` para el generador,
   cortes a evitar y un consejo. Se puede filtrar por largo (corto/medio/largo).
   Cuenta en el tope diario de IA de siempre.
3. Cada corte arma un **prompt** (`src/cortes/prompt.js`) para pegarlo en la app
   de Gemini junto con la selfie: los modelos de imágenes no tienen capa gratis.
4. `POST /api/cortes/probar` (`probarCorte`) genera la foto en el servidor con el
   **modelo de imágenes**, que edita SOLO el pelo (misma cara, ropa, fondo y luz).
   **Está apagada** (responde 503) mientras no pongas `CORTES_FOTOS_IA=1` en el
   servidor: actívala solo si activas la facturación de Gemini.
   Tiene su propio tope: `LIMITE_DIARIO_IMAGENES` (8 al día) en la columna
   `uso_ia.imagenes` → **hay que correr `npm run db:migrar`** una vez.
5. Las pruebas se guardan **solo en el teléfono** (`documentos/cortes/` + clave
   local `cortes`, `src/cortes/guardado.js`): nunca se sincronizan y se borran al
   cerrar sesión. El servidor no guarda ni la selfie ni el resultado.

Variables: usa la misma `GEMINI_API_KEY`. Opcional `GEMINI_IMAGE_MODEL`
(por defecto `gemini-3.1-flash-image`; `gemini-3.1-flash-lite-image` es más
barato pero se parece menos a la persona). Generar imágenes **no** entra en la
capa gratis de Gemini en todos los modelos: revisa la facturación del proyecto en
AI Studio. El diagnóstico `/api/comida/estado` incluye `geminiImagenes` (si el
modelo de imágenes existe y la clave tiene acceso).

```bash
npm run db:migrar        # agrega uso_ia.imagenes
npm run test:cortes      # rutas contra un Gemini y una base falsos
npm run api:deploy       # publica las rutas nuevas
```

Las rutas son nuevas en el servidor y la pantalla usa `expo-image-picker`,
`expo-file-system` y `expo-sharing`, que el APK ya trae: basta con
`npm run app:update` (OTA) después del deploy.

### Privacidad y seguridad (Ley 1581 de 2012)

La app pide la **autorización de tratamiento de datos** antes de sincronizar
(casillas en el registro y, para las cuentas que ya existían o que entran con
Google, la pantalla `PantallaAutorizacion`). Los **datos sensibles** (comida y
bitácoras, y las fotos para la IA) son una autorización aparte y opcional: sin
ella esas claves se quedan solo en el teléfono y la IA de fotos responde 403.
Cada decisión queda en la tabla `autorizaciones` como prueba.

**Más → Privacidad y seguridad** reúne los derechos del titular: ver qué autorizó
y cuándo, retirar los datos sensibles (se borran de la nube al instante),
exportar, reclamar, borrar la cuenta, ver la actividad de la cuenta y cerrar la
sesión en los otros dispositivos.

Protocolos (incidentes, consultas y reclamos, cambio de política, orden de
despliegue) y pendientes antes de publicar: **[docs/SEGURIDAD.md](docs/SEGURIDAD.md)**.
Pruebas: `npm run test:legal`.

Para desplegar este cambio, el orden importa: `npm run db:migrar` →
`npm run app:update` → `npm run api:deploy`.

## Desarrollo

```bash
npm install
cp .env.example .env.local   # y completa DATABASE_URL y JWT_SECRET (el resto es opcional en desarrollo)
npx expo start
```

En desarrollo las rutas `/api` las sirve el mismo `expo start`, así que el
celular y la tablet conectados al servidor de desarrollo ya usan Neon.

### Revisar antes de subir

```bash
npx eslint .        # lint
npx tsc --noEmit    # tipos
npm test            # todas las pruebas (Gemini, Neon y Google falsos: sin secretos)
```

GitHub Actions (`.github/workflows/ci.yml`) corre lo mismo en cada PR y en cada
push a `main`. Si se pone en rojo, no mezcles hasta arreglarlo.

## Desplegar el backend (EAS Hosting)

Una sola vez, sube los secretos al entorno `production` de EAS:

```bash
eas env:set --name DATABASE_URL --value "<cadena pooled de Neon>" --environment production --visibility sensitive
eas env:set --name JWT_SECRET --value "<mismo valor que .env.local>" --environment production --visibility sensitive
eas env:set --name RESEND_API_KEY --value "<clave de Resend>" --environment production --visibility sensitive
eas env:set --name CORREO_REMITENTE --value "MyBestVersion <no-responder@tudominio.com>" --environment production --visibility plaintext
eas env:set --name GOOGLE_CLIENT_IDS --value "<client ID Web>" --environment production --visibility plaintext
```

(Con Brevo en vez de Resend: `BREVO_API_KEY` en lugar de `RESEND_API_KEY`.)

Después, cada vez que cambie algo en `app/api` o `src/server`:

```bash
npm run api:deploy
```

La URL resultante (`https://<nombre>.expo.app`) va en `app.json` →
`plugins` → `expo-router` → `origin`, para que el APK sepa a dónde llamar.

## Generar el APK (EAS Build)

```bash
npx eas-cli login
npx eas-cli build -p android --profile preview
```

Para el botón de Google, el build necesita el client ID Web (va dentro de la app):

```bash
eas env:set --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "<client ID Web>" --environment preview --environment production --visibility plaintext
```

Configurar Google (una vez, en [Google Cloud → Credenciales](https://console.cloud.google.com/apis/credentials)):

1. Pantalla de consentimiento de OAuth (nombre de la app, tu correo).
2. Client ID de tipo **Web** → ese valor va en `GOOGLE_CLIENT_IDS` y
   `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
3. Client ID de tipo **Android**, paquete `com.gabcastro.MyBestVersion` y la
   huella **SHA-1** del certificado con que firma EAS (`npx eas-cli credentials`
   → Android → Keystore). Uno por cada certificado (y el de Play App Signing si
   publicas en Play Store). Si falta, Google responde `DEVELOPER_ERROR`.

El botón no aparece en Expo Go, en web ni si falta `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
Para iOS haría falta además un client ID iOS y `iosUrlScheme` en el plugin de `app.json`.

### Mandar cambios sin APK nuevo (EAS Update)

```bash
npm run app:update -- "Qué cambió"
```

`scripts/publicar-ota.mjs` busca la huella (runtime version) del último APK
`preview`, publica con ella y deja `app.json` como estaba. Hace falta porque la
huella por fingerprint también cambia con los `scripts` de `package.json`,
`.gitignore` o `eas.json`, y entonces la actualización no le llegaría al APK.
Solo para cambios de JavaScript: una librería nativa, un permiso o un ícono
necesitan APK nuevo. Si no encuentra la huella, no publica nada.

- `preview` → `.apk` instalable directo (`android.buildType: "apk"`)
- `production` → `.aab` para Play Store

Las notificaciones de rutinas solo se pueden probar completas en el APK, no en Expo Go.

### Sonidos de las alarmas

Cada alarma elige su sonido (Clásica, Amanecer, Campanas, Marimba, Retro,
Sirena o el del celular). Los `.wav` de `assets/sounds` salen de
`node scripts/generar-sonidos-alarma.mjs` (sintetizados, sin licencias) y el
plugin de `expo-notifications` los copia a `res/raw`, así que **necesitan APK
nuevo**: por OTA no llegan. Si el APK no los trae, la alarma suena con el tono
del celular (nunca muda) y "Probar" lo avisa. En Android el sonido es del
canal y un canal no se puede cambiar: si retocas un sonido, sube la versión de
su id en `src/storage/programadorAlarmas.js`.
