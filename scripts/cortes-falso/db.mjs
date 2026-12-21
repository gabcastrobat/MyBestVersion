// Base en memoria: solo las consultas de auth.usuarioDe, usoIa.ts y las
// autorizaciones de datos (legal.ts)
import { POLITICA_VERSION } from "../../src/utils/legal.js";
// sinSensibles: la cuenta no autorizó datos sensibles (fotos de la cara)
export const db = { usuario: null, usos: 0, imagenes: 0, sinColumna: false, sinSensibles: false };
const responder = (q, v) => {
  q = q.replace(/\s+/g, " ").trim();
  if (q.startsWith("select id, email, nombre")) return db.usuario && v[0] === db.usuario.id ? [{ ...db.usuario }] : [];
  if (q.startsWith("select tipo, otorgada, version, creado_en from autorizaciones")) {
    return [
      { tipo: "tratamiento", otorgada: true, version: POLITICA_VERSION, creado_en: "1" },
      { tipo: "sensibles", otorgada: !db.sinSensibles, version: POLITICA_VERSION, creado_en: "2" },
    ];
  }
  // usoIa.reservar: suma 1 solo si queda cupo (v[1] = límite) y devuelve el total
  const reserva = /^insert into uso_ia \(usuario_id, fecha, (usos|imagenes)\)/.exec(q);
  if (reserva) {
    const col = reserva[1];
    if (col === "imagenes" && db.sinColumna) throw Object.assign(new Error("column does not exist"), { code: "42703" });
    if (db[col] >= v[1]) return [];
    db[col]++;
    return [{ n: db[col] }];
  }
  // usoIa.devolver
  const devolucion = /^update uso_ia set (usos|imagenes) = greatest/.exec(q);
  if (devolucion) { db[devolucion[1]] = Math.max(0, db[devolucion[1]] - 1); return []; }
  throw new Error("Consulta no esperada: " + q);
};
export function sql() {
  const f = async (strings, ...v) => responder(strings.join("?"), v);
  f.query = async (q, v = []) => responder(q, v);
  return f;
}
