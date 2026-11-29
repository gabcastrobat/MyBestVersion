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
