// Base en memoria: solo las consultas de auth.usuarioDe y usoIa.ts
export const db = { usuario: null, usos: 0, imagenes: 0, sinColumna: false };
const responder = (q, v) => {
  q = q.replace(/\s+/g, " ").trim();
  if (q.startsWith("select id, email, nombre")) return db.usuario && v[0] === db.usuario.id ? [{ ...db.usuario }] : [];
  if (q.startsWith("select usos from uso_ia")) return [{ usos: db.usos }];
  if (q.startsWith("select imagenes from uso_ia")) {
    if (db.sinColumna) throw Object.assign(new Error("column does not exist"), { code: "42703" });
    return [{ imagenes: db.imagenes }];
  }
  if (q.startsWith("insert into uso_ia (usuario_id, fecha, usos, imagenes)")) { db.imagenes++; return []; }
  if (q.startsWith("insert into uso_ia")) { db.usos++; return []; }
  throw new Error("Consulta no esperada: " + q);
};
export function sql() {
  const f = async (strings, ...v) => responder(strings.join("?"), v);
  f.query = async (q, v = []) => responder(q, v);
  return f;
}
