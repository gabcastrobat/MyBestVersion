// Base de datos en memoria: entiende solo las consultas de src/server/googleCalendar.ts
export const db = { conexion: null, eventos: new Map(), tareas: null, log: [] };
export function sql() {
  return async (strings, ...v) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    db.log.push(q.slice(0, 50));
    if (q.startsWith("update google_calendario set sincronizando_hasta = now()")) {
      if (!db.conexion || db.conexion.lock) return [];
      db.conexion.lock = true; return [{ usuario_id: v[0] }];
    }
    if (q.startsWith("update google_calendario set sincronizando_hasta = null")) { if (db.conexion) db.conexion.lock = false; return []; }
    if (q.startsWith("select email, refresh_cifrado")) return db.conexion ? [{ ...db.conexion }] : [];
    if (q.startsWith("select valor from datos_usuario")) return db.tareas ? [{ valor: db.tareas }] : [];
    if (q.startsWith("select tarea_id")) return [...db.eventos.values()].map((m) => ({ ...m }));
    if (q.startsWith("insert into google_eventos")) {
      const [, tarea_id, evento_id, huella, completada, fecha] = v;
      db.eventos.set(tarea_id, { tarea_id, evento_id, huella, completada, fecha }); return [];
    }
    if (q.startsWith("delete from google_eventos where usuario_id = ? and tarea_id")) { db.eventos.delete(v[1]); return []; }
    if (q.startsWith("delete from google_eventos")) { db.eventos.clear(); return []; }
    if (q.startsWith("delete from google_calendario")) { db.conexion = null; return []; }
    if (q.startsWith("update google_calendario set sincronizado_en")) { db.conexion.sincronizado_en = "ahora"; db.conexion.ultimo_error = null; return []; }
    if (q.startsWith("update google_calendario set ultimo_error")) { db.conexion.ultimo_error = v[0]; return []; }
    if (q.startsWith("update google_calendario set calendario_id")) { db.conexion.calendario_id = v[0]; return []; }
    if (q.startsWith("insert into google_calendario")) {
      const [, email, refresh_cifrado, calendario_id, zona] = v;
      db.conexion = { email, refresh_cifrado, calendario_id, zona, ultimo_error: null, sincronizado_en: null, lock: false }; return [];
    }
    throw new Error("Consulta no esperada: " + q);
  };
}
