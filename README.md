# 📱 MyBestVersion

App de productividad personal (React Native + Expo SDK 54 + Expo Router).
Hábitos con recordatorios diarios, tareas, gastos y perfil, todo guardado en el
dispositivo con AsyncStorage.

## Módulos

| Tab      | Qué hace |
| -------- | -------- |
| Hoy      | Progreso del día con cuy motivador, lista única de hábitos y tareas marcables, gasto de hoy |
| Más      | Menú con Mi plan, Gym, Alarmas, Gastos y Perfil (las pestañas de la barra son Hoy, Hábitos, Tareas, Calendario y Más) |
| Hábitos  | Rutinas y hábitos ancla unificados: hora con recordatorio diario (opcional), versión mínima, meta de días por semana y máx. 3 hábitos ancla; incluye la cola de metas por área y el historial |
| Tareas   | Tareas con prioridad; al cambiar de día se limpian las ya completadas |
| Gastos   | Gastos por Hoy / Semana / Mes con gráfico por categoría |
| Perfil   | Nombre, email, teléfono y foto |
| Mi plan  | Victorias rápidas y revisión semanal (acceso desde Más) |
| Comida   | Estilo BitePal: calorías y macros con foto o texto (IA), agua, ayuno intermitente, peso, metas calculadas y el cuy como compañero (acceso desde Más) |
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

- **Cuentas**: `POST /api/auth/registro`, `POST /api/auth/login`, `GET /api/auth/yo`.
  Contraseñas con PBKDF2-SHA256 + sal; la sesión es un JWT (180 días) guardado
  con `expo-secure-store`. Sin sesión, la app muestra `PantallaCuenta`.
- **Datos**: los archivos de `src/storage` usan `src/sync/almacen.js` en vez de
  AsyncStorage. Escriben en el dispositivo (funciona sin internet) y marcan la
  clave como pendiente; `src/sync/motor.js` la sube a los 2 s y baja lo nuevo
  al abrir la app o volver a ella. Cada clave viaja entera; gana la última
  escritura que llega al servidor.
- **Qué se sincroniza**: ver `CLAVES_SINCRONIZADAS` en `src/sync/almacen.js`.
  El entreno en curso, el caché del clima y los respaldos se quedan locales.
  Las **fotos** (perfil y prendas) siguen en el dispositivo: en el otro se ve
  la prenda sin foto.
- **Primer inicio de sesión en un dispositivo**: manda la nube; lo local que
  era distinto queda en `respaldo_local_<clave>` y lo que solo existía aquí se sube.
- **Cerrar sesión** (Perfil → Cuenta) sube lo pendiente y borra los datos del
  dispositivo; vuelven al iniciar sesión.

Esquema: `db/schema.sql` (`usuarios`, `datos_usuario`). Para aplicarlo:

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

### Gamificación (estilo Habitica)

```
src/juego/reglas.js, logros.js   →  src/storage/personaje.js  →  usePersonaje
   (reglas puras, se prueban         (aplica, guarda en cola,      + AvisosJuego
    con npm run test:juego)           avisa con escucharJuego)       (toast global)
```

- **Ganar**: hábito (+10 XP / +5 oro, mínimo la mitad, bono por racha hasta +50 %),
  tareas según prioridad, comidas (hasta 6 al día), meta de agua, ayuno cumplido, peso.
  Cada premio se guarda con una clave `tipo:id:fecha`: desmarcar lo devuelve exacto
  y no se puede cobrar dos veces.
- **Perder**: al abrir la app en un día nuevo (`storage/cierreDiario.js`) cada hábito
  **diario** no cumplido quita 5 de vida (7 si es ancla). Máx. 7 días hacia atrás.
  Vida en 0 = muerte suave: conservas el nivel, pierdes la mitad del oro y la XP del nivel.
  Comer nunca quita vida.
- **Gastar**: tienda con recompensas propias + poción de vida.

### Comida (estilo BitePal) e IA

- Todo en la clave `comida` (`src/storage/comida.js`); las fotos NO se guardan.
- La foto se reduce a 768 px y va a `POST /api/comida/analizar`, que llama a Gemini
  con la clave del servidor (`src/server/gemini.ts`) y devuelve alimentos con
  calorías y macros. La app nunca ve la API key. Todo se puede corregir antes de guardar.
- Variables nuevas: `GEMINI_API_KEY` (gratis en https://aistudio.google.com/apikey)
  y `GEMINI_MODEL` opcional. En producción:

```bash
eas env:set --name GEMINI_API_KEY --value "<tu clave>" --environment production --visibility sensitive
npm run api:deploy
```

## Desarrollo

```bash
npm install
cp .env.example .env.local   # y completa DATABASE_URL y JWT_SECRET
npx expo start
```

En desarrollo las rutas `/api` las sirve el mismo `expo start`, así que el
celular y la tablet conectados al servidor de desarrollo ya usan Neon.

## Desplegar el backend (EAS Hosting)

Una sola vez, sube los secretos al entorno `production` de EAS:

```bash
eas env:set --name DATABASE_URL --value "<cadena pooled de Neon>" --environment production --visibility sensitive
eas env:set --name JWT_SECRET --value "<mismo valor que .env.local>" --environment production --visibility sensitive
```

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

- `preview` → `.apk` instalable directo (`android.buildType: "apk"`)
- `production` → `.aab` para Play Store

Las notificaciones de rutinas solo se pueden probar completas en el APK, no en Expo Go.
