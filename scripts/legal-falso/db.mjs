// Base en memoria: solo las consultas de auth.usuarioDe, legal.ts, sync y
// /api/auth/sesiones. Una sola cuenta (db.usuario).
export const db = {
  usuario: null, // { id, email, nombre, password_hash, password_cambiado_en, sesiones_desde }
  autorizaciones: [], // { tipo, otorgada, version, medio, ip, creado_en, id }
  datos: new Map(), // clave → { valor, version }
  eventos: [],
  version: 0,
  n: 0,
};
const ahora = () => new Date(Date.now() + db.n).toISOString(); // orden estable

const responder = (q, v) => {
  q = q.replace(/\s+/g, " ").trim();
  if (q.startsWith("select id, email, nombre, password_hash, password_cambiado_en, sesiones_desde from usuarios")) {
    return db.usuario && v[0] === db.usuario.id ? [{ ...db.usuario }] : [];
  }
  if (q.startsWith("update usuarios set sesiones_desde = to_timestamp(?)")) {
    db.usuario.sesiones_desde = new Date(v[0] * 1000).toISOString();
    const { id, email, nombre, password_hash } = db.usuario;
    return [{ id, email, nombre, password_hash }];
  }
  if (q.startsWith("select tipo, otorgada, version, creado_en from autorizaciones")) {
    return db.autorizaciones.filter((a) => a.usuario_id === v[0]).map((a) => ({ ...a }));
  }
  if (q.startsWith("insert into autorizaciones")) {
    const [usuario_id, tipo, otorgada, version, medio, ip] = v;
    db.n++;
    db.autorizaciones.push({ id: db.n, usuario_id, tipo, otorgada, version, medio, ip, creado_en: ahora() });
    return [];
  }
  if (q.startsWith("delete from datos_usuario where usuario_id = ? and clave = any(?)")) {
    for (const k of v[1]) db.datos.delete(k);
    return [];
  }
  if (q.startsWith("insert into eventos_cuenta")) {
    db.n++;
    db.eventos.push({ id: db.n, usuario_id: v[0], tipo: v[1], ip: v[2], creado_en: ahora() });
    return [];
  }
  if (q.startsWith("delete from eventos_cuenta")) return [];
  if (q.startsWith("select tipo, ip, creado_en from eventos_cuenta")) {
    return db.eventos.filter((e) => e.usuario_id === v[0]).reverse().slice(0, v[1]);
  }
  if (q.startsWith("select clave, valor, version::text as version from datos_usuario")) {
    return [...db.datos.entries()]
      .filter(([, d]) => d.version > v[1])
      .sort((a, b) => a[1].version - b[1].version)
      .map(([clave, d]) => ({ clave, valor: d.valor, version: String(d.version) }));
  }
  if (q.startsWith("insert into datos_usuario")) {
    const [, clave, valor] = v;
    db.datos.set(clave, { valor: JSON.parse(valor), version: ++db.version });
    return [{ clave, version: String(db.version) }];
  }
  throw new Error("Consulta no esperada: " + q);
};

export function sql() {
  const f = async (strings, ...v) => responder(strings.join("?"), v);
  f.query = async (q, v = []) => responder(q, v);
  f.transaction = (consultas) => Promise.all(consultas);
  return f;
}
