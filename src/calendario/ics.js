// Lector de calendarios .ics (iCalendar), p. ej. la "Dirección secreta en
// formato iCal" de Google Calendar. JS puro: se prueba con
// `npm run test:calendario`.
//
// Cubre lo que traen Google y Outlook en la práctica, no todo el RFC 5545:
// - Eventos con hora (UTC "Z", con TZID o "flotantes") y de todo el día.
// - Repetición (RRULE): DAILY, WEEKLY, MONTHLY y YEARLY con INTERVAL, COUNT,
//   UNTIL, BYDAY (también "1MO", "-1FR" en mensual) y BYMONTHDAY.
// - EXDATE (días quitados), RECURRENCE-ID (una ocurrencia cambiada) y
//   STATUS:CANCELLED.
//
// Las horas se pasan a la hora del celular. Si la zona del evento no se
// puede calcular (nombre raro de Windows, motor sin Intl), se toma la hora
// tal cual, que en Colombia es lo correcto casi siempre.

const DIAS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
// Tope de vueltas al expandir una repetición (por si viene una regla loca)
const MAX_ITERACIONES = 5000;

const pad = (n) => String(n).padStart(2, "0");
const fechaStr = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/** "YYYY-MM-DD" + n días (con fechas UTC para no depender de la zona). */
export function sumarDiasStr(fecha, n) {
  const [y, m, d] = fecha.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return fechaStr(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

// 0 = domingo ... 6 = sábado
const diaSemanaStr = (fecha) => {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const diasDelMes = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// ---------- Lectura del texto ----------

/** Une las líneas partidas (las que siguen empiezan con espacio o tab). */
export function desplegarLineas(texto) {
  const crudas = String(texto ?? "").split(/\r?\n/);
  const lineas = [];
  for (const l of crudas) {
    if ((l.startsWith(" ") || l.startsWith("\t")) && lineas.length) {
      lineas[lineas.length - 1] += l.slice(1);
    } else if (l.length) {
      lineas.push(l);
    }
  }
  return lineas;
}

// "DTSTART;TZID=America/Bogota:20260727T070000" → { nombre, params, valor }
function parsearLinea(linea) {
  let enComillas = false;
  let dosPuntos = -1;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') enComillas = !enComillas;
    else if (c === ":" && !enComillas) {
      dosPuntos = i;
      break;
    }
  }
  if (dosPuntos < 0) return null;
  const [nombre, ...partes] = linea.slice(0, dosPuntos).split(";");
  const params = {};
  for (const p of partes) {
    const igual = p.indexOf("=");
    if (igual > 0) params[p.slice(0, igual).toUpperCase()] = p.slice(igual + 1).replace(/^"|"$/g, "");
  }
  return { nombre: nombre.toUpperCase(), params, valor: linea.slice(dosPuntos + 1) };
}

const desescapar = (v) =>
  v.replace(/\\([\\;,nN])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));

/**
 * Fecha de iCalendar → { fecha: "YYYY-MM-DD", h, mi, s, todoElDia, utc, tzid }
 * o null si no se entiende.
 */
export function parsearFecha(valor, params = {}) {
  const v = String(valor).trim();
  const soloDia = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (soloDia || params.VALUE === "DATE") {
    const m = soloDia ?? /^(\d{4})(\d{2})(\d{2})/.exec(v);
    if (!m) return null;
    return { fecha: fechaStr(+m[1], +m[2], +m[3]), h: 0, mi: 0, s: 0, todoElDia: true, utc: false, tzid: null };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return null;
  return {
    fecha: fechaStr(+m[1], +m[2], +m[3]),
    h: +m[4],
    mi: +m[5],
    s: +m[6],
    todoElDia: false,
    utc: m[7] === "Z",
    tzid: m[7] === "Z" ? null : (params.TZID ?? null),
  };
}

// Diferencia (ms) entre la hora de `tz` y UTC en el instante `ms`; null si no se puede
function desfaseZona(tz, ms) {
  try {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(ms));
    const v = Object.fromEntries(partes.map((p) => [p.type, Number(p.value)]));
    const comoUtc = Date.UTC(v.year, v.month - 1, v.day, v.hour % 24, v.minute, v.second);
    return Number.isFinite(comoUtc) ? comoUtc - ms : null;
  } catch {
    return null;
  }
}

/** Hora de pared en una fecha y zona → instante (ms). */
export function aInstante(fecha, h, mi, s, { utc = false, tzid = null } = {}) {
  const [y, m, d] = fecha.split("-").map(Number);
  if (utc) return Date.UTC(y, m - 1, d, h, mi, s);
  if (tzid) {
    const supuesto = Date.UTC(y, m - 1, d, h, mi, s);
    const d1 = desfaseZona(tzid, supuesto);
    if (d1 !== null) {
      let ms = supuesto - d1;
      const d2 = desfaseZona(tzid, ms);
      if (d2 !== null && d2 !== d1) ms = supuesto - d2;
      return ms;
    }
  }
  // Flotante o zona desconocida: hora del celular
  return new Date(y, m - 1, d, h, mi, s).getTime();
}

// "P1D", "PT1H30M", "P1W" → ms
function parsearDuracion(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v).trim());
  if (!m) return null;
  const [, signo, w, d, h, mi, s] = m.map((x) => x ?? 0);
  const ms = ((+w * 7 + +d) * 24 * 3600 + +h * 3600 + +mi * 60 + +s) * 1000;
  return signo === "-" ? -ms : ms;
}

function parsearRrule(v) {
  const r = {};
  for (const parte of String(v).split(";")) {
    const [k, val] = parte.split("=");
    if (k && val !== undefined) r[k.toUpperCase()] = val;
  }
  const freq = r.FREQ;
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return null;
  return {
    freq,
    intervalo: Math.max(1, parseInt(r.INTERVAL ?? "1", 10) || 1),
    cuenta: r.COUNT ? parseInt(r.COUNT, 10) : null,
    hasta: r.UNTIL ? parsearFecha(r.UNTIL) : null,
    porDia: r.BYDAY
      ? r.BYDAY.split(",")
          .map((x) => /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x.trim()))
          .filter(Boolean)
          .map((x) => ({ n: x[1] ? parseInt(x[1], 10) : null, dia: DIAS.indexOf(x[2]) }))
      : null,
    porDiaMes: r.BYMONTHDAY ? r.BYMONTHDAY.split(",").map((x) => parseInt(x, 10)).filter(Boolean) : null,
  };
}

/**
 * Texto .ics → { nombre, eventos }. Cada evento:
 * { uid, titulo, lugar, inicio (fecha parseada), finMs|null, finFecha|null,
 *   duracionMs|null, rrule|null, exdates: Set<string>, recurrenciaDe: string|null }
 * Las claves de exdates y recurrenciaDe son "YYYY-MM-DD" (todo el día) o el
 * instante en ms como texto.
 */
export function parsearIcs(texto) {
  const lineas = desplegarLineas(texto);
  let nombre = null;
  const eventos = [];
  let actual = null;
  let profundidad = 0; // para ignorar VALARM dentro de VEVENT

  for (const linea of lineas) {
    const p = parsearLinea(linea);
    if (!p) continue;
    if (p.nombre === "BEGIN") {
      if (p.valor === "VEVENT") {
        actual = { exdates: new Set(), cancelado: false };
        profundidad = 0;
      } else if (actual) profundidad++;
      continue;
    }
    if (p.nombre === "END") {
      if (p.valor === "VEVENT" && actual) {
        if (actual.inicio && !actual.cancelado) eventos.push(cerrarEvento(actual));
        actual = null;
      } else if (actual) profundidad--;
      continue;
    }
    if (!actual) {
      if (p.nombre === "X-WR-CALNAME") nombre = desescapar(p.valor);
      continue;
    }
    if (profundidad > 0) continue;
    switch (p.nombre) {
      case "UID":
        actual.uid = p.valor;
        break;
      case "SUMMARY":
        actual.titulo = desescapar(p.valor);
        break;
      case "LOCATION":
        actual.lugar = desescapar(p.valor);
        break;
      case "DTSTART":
        actual.inicio = parsearFecha(p.valor, p.params);
        break;
      case "DTEND":
        actual.fin = parsearFecha(p.valor, p.params);
        break;
      case "DURATION":
        actual.duracion = parsearDuracion(p.valor);
        break;
      case "RRULE":
        actual.rrule = parsearRrule(p.valor);
        break;
      case "EXDATE":
        for (const v of p.valor.split(",")) {
          const f = parsearFecha(v, p.params);
          if (f) actual.exdates.add(claveDe(f));
        }
        break;
      case "RECURRENCE-ID": {
        const f = parsearFecha(p.valor, p.params);
        if (f) actual.recurrenciaDe = claveDe(f);
        break;
      }
      case "STATUS":
        if (p.valor.toUpperCase() === "CANCELLED") actual.cancelado = true;
        break;
      default:
    }
  }
  return { nombre, eventos };
}

// Clave para comparar ocurrencias: la fecha si es de todo el día; si no, el instante
function claveDe(f) {
  return f.todoElDia ? f.fecha : String(aInstante(f.fecha, f.h, f.mi, f.s, f));
}

function cerrarEvento(a) {
  const ini = a.inicio;
  let duracionMs = a.duracion ?? null;
  let dias = null;
  if (ini.todoElDia) {
    if (a.fin?.todoElDia) dias = Math.max(1, diferenciaDias(ini.fecha, a.fin.fecha));
    else if (duracionMs) dias = Math.max(1, Math.round(duracionMs / 86400000));
    else dias = 1;
    duracionMs = null;
  } else if (a.fin && !a.fin.todoElDia) {
    duracionMs = aInstante(a.fin.fecha, a.fin.h, a.fin.mi, a.fin.s, a.fin) - aInstante(ini.fecha, ini.h, ini.mi, ini.s, ini);
  }
  if (!ini.todoElDia && !(duracionMs > 0)) duracionMs = 0;
  return {
    uid: a.uid ?? `${ini.fecha}-${a.titulo ?? ""}`,
    titulo: (a.titulo ?? "").trim() || "(Sin título)",
    lugar: a.lugar?.trim() || null,
    inicio: ini,
    duracionMs,
    dias,
    rrule: a.rrule ?? null,
    exdates: [...a.exdates],
    recurrenciaDe: a.recurrenciaDe ?? null,
  };
}

function diferenciaDias(a, b) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

// ---------- Repeticiones ----------

// Fechas ("YYYY-MM-DD") candidatas de la regla, en orden, desde el inicio.
// Con `saltarA` (solo si la regla no tiene COUNT) se brinca de una vez los
// periodos completos anteriores a esa fecha: un "todos los días desde 2015"
// no tiene que dar 4.000 vueltas para llegar a hoy.
function* fechasDeRegla(inicio, r, saltarA = null) {
  const [y0, m0] = inicio.split("-").map(Number);
  const saltoDias = saltarA && saltarA > inicio ? diferenciaDias(inicio, saltarA) : 0;
  if (r.freq === "DAILY") {
    const k0 = Math.floor(saltoDias / r.intervalo);
    for (let i = k0; ; i++) yield sumarDiasStr(inicio, i * r.intervalo);
  }
  if (r.freq === "WEEKLY") {
    const dias = r.porDia?.length ? [...new Set(r.porDia.map((x) => x.dia))] : [diaSemanaStr(inicio)];
    // Semanas de lunes a domingo (WKST=MO, lo que usa Google)
    const lunes = sumarDiasStr(inicio, -((diaSemanaStr(inicio) + 6) % 7));
    const orden = dias.map((d) => (d + 6) % 7).sort((a, b) => a - b);
    const semana0 = Math.max(0, Math.floor(saltoDias / 7 / r.intervalo) - 1) * r.intervalo;
    for (let semana = semana0; ; semana += r.intervalo) {
      for (const o of orden) {
        const f = sumarDiasStr(lunes, semana * 7 + o);
        if (f >= inicio) yield f;
      }
    }
  }
  if (r.freq === "MONTHLY") {
    const k0 = Math.max(0, Math.floor(saltoDias / 31 / r.intervalo) - 1) * r.intervalo;
    for (let k = k0; ; k += r.intervalo) {
      const total = m0 - 1 + k;
      const y = y0 + Math.floor(total / 12);
      const m = (total % 12) + 1;
      const n = diasDelMes(y, m);
      let dias;
      if (r.porDia?.length) {
        dias = [];
        for (const { n: orden, dia } of r.porDia) {
          const delMes = [];
          for (let d = 1; d <= n; d++) if (diaSemanaStr(fechaStr(y, m, d)) === dia) delMes.push(d);
          if (orden === null) dias.push(...delMes);
          else {
            const d = orden > 0 ? delMes[orden - 1] : delMes[delMes.length + orden];
            if (d) dias.push(d);
          }
        }
      } else if (r.porDiaMes?.length) {
        dias = r.porDiaMes.map((d) => (d > 0 ? d : n + d + 1)).filter((d) => d >= 1 && d <= n);
      } else {
        const d0 = Number(inicio.slice(8, 10));
        dias = d0 <= n ? [d0] : []; // un 31 se salta los meses cortos (así lo hace Google)
      }
      for (const d of [...new Set(dias)].sort((a, b) => a - b)) {
        const f = fechaStr(y, m, d);
        if (f >= inicio) yield f;
      }
    }
  }
  if (r.freq === "YEARLY") {
    const [, mes, dia] = inicio.split("-").map(Number);
    const k0 = Math.max(0, Math.floor(saltoDias / 366 / r.intervalo) - 1) * r.intervalo;
    for (let k = k0; ; k += r.intervalo) {
      const y = y0 + k;
      if (dia <= diasDelMes(y, mes)) yield fechaStr(y, mes, dia);
    }
  }
}

/**
 * Ocurrencias de los eventos que tocan [desde, hasta) ("YYYY-MM-DD").
 * Cada una: { uid, titulo, lugar, todoElDia, fecha, dias } (todo el día) o
 * { uid, titulo, lugar, todoElDia: false, inicioMs, finMs }.
 */
export function ocurrencias(eventos, desde, hasta) {
  // Ocurrencias cambiadas (RECURRENCE-ID): la original no se muestra
  const cambiadas = new Map();
  for (const e of eventos) {
    if (!e.recurrenciaDe) continue;
    if (!cambiadas.has(e.uid)) cambiadas.set(e.uid, new Set());
    cambiadas.get(e.uid).add(e.recurrenciaDe);
  }
  const salida = [];
  // Para eventos con hora se mira un día antes: uno de la noche anterior puede pasar la medianoche
  const desdeAmplio = sumarDiasStr(desde, -1);

  for (const e of eventos) {
    const ini = e.inicio;
    const quitar = new Set([...(e.exdates ?? []), ...(e.recurrenciaDe ? [] : (cambiadas.get(e.uid) ?? []))]);
    const emitir = (fecha) => {
      if (ini.todoElDia) {
        if (quitar.has(fecha)) return;
        if (sumarDiasStr(fecha, e.dias) <= desde || fecha >= hasta) return;
        salida.push({ uid: e.uid, titulo: e.titulo, lugar: e.lugar, todoElDia: true, fecha, dias: e.dias });
      } else {
        const inicioMs = aInstante(fecha, ini.h, ini.mi, ini.s, ini);
        if (quitar.has(String(inicioMs))) return;
        salida.push({
          uid: e.uid,
          titulo: e.titulo,
          lugar: e.lugar,
          todoElDia: false,
          inicioMs,
          finMs: inicioMs + e.duracionMs,
        });
      }
    };

    if (!e.rrule || e.recurrenciaDe) {
      emitir(ini.fecha);
      continue;
    }
    const r = e.rrule;
    let n = 0;
    let vueltas = 0;
    const saltarA = r.cuenta === null ? sumarDiasStr(desde, -Math.max(2, e.dias ?? 0)) : null;
    for (const f of fechasDeRegla(ini.fecha, r, saltarA)) {
      if (++vueltas > MAX_ITERACIONES) break;
      if (r.cuenta !== null && n >= r.cuenta) break;
      if (r.hasta) {
        if (r.hasta.todoElDia || ini.todoElDia) {
          if (f > r.hasta.fecha) break;
        } else if (aInstante(f, ini.h, ini.mi, ini.s, ini) > aInstante(r.hasta.fecha, r.hasta.h, r.hasta.mi, r.hasta.s, r.hasta)) break;
      }
      if (f >= hasta) break;
      n++;
      if (f >= (ini.todoElDia ? sumarDiasStr(desde, -(e.dias - 1)) : desdeAmplio)) emitir(f);
    }
  }
  // Los de una sola vez fuera de la ventana se filtran aquí
  return salida.filter((o) =>
    o.todoElDia ? true : fechaLocalMs(o.finMs) >= desde && fechaLocalMs(o.inicioMs) < hasta,
  );
}

// "YYYY-MM-DD" en hora del celular
export function fechaLocalMs(ms) {
  const d = new Date(ms);
  return fechaStr(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/**
 * Ocurrencias → { "YYYY-MM-DD": [{ uid, titulo, lugar, inicio, fin }] } con
 * `inicio`/`fin` en minutos del día (null = todo el día), igual que los
 * eventos de calendario/eventos.js. Un evento que pasa la medianoche sale en
 * cada día que toca.
 */
export function agruparPorDia(lista, desde, hasta) {
  const porDia = {};
  const poner = (fecha, ev) => {
    if (fecha < desde || fecha >= hasta) return;
    (porDia[fecha] ??= []).push(ev);
  };
  for (const o of lista) {
    const base = { uid: o.uid, titulo: o.titulo, lugar: o.lugar };
    if (o.todoElDia) {
      for (let i = 0; i < o.dias; i++) poner(sumarDiasStr(o.fecha, i), { ...base, inicio: null, fin: null });
      continue;
    }
    const iniD = new Date(o.inicioMs);
    const finD = new Date(Math.max(o.finMs, o.inicioMs));
    let fecha = fechaLocalMs(o.inicioMs);
    const ultima = fechaLocalMs(finD.getTime());
    for (let i = 0; fecha <= ultima && i < 60; i++, fecha = sumarDiasStr(fecha, 1)) {
      const esPrimero = i === 0;
      const esUltimo = fecha === ultima;
      const inicio = esPrimero ? iniD.getHours() * 60 + iniD.getMinutes() : 0;
      const fin = esUltimo ? finD.getHours() * 60 + finD.getMinutes() : 24 * 60;
      // Termina justo a medianoche: ese día no se dibuja
      if (!esPrimero && fin === 0) continue;
      poner(fecha, { ...base, inicio, fin: Math.max(fin, inicio) });
    }
  }
  return porDia;
}

/**
 * Deja solo lo que puede servir desde `desde` en adelante (para guardar
 * menos en el teléfono): los eventos de una vez que ya terminaron se van.
 */
export function podar(eventos, desde) {
  return eventos.filter((e) => {
    if (e.rrule && !e.recurrenciaDe) {
      const h = e.rrule.hasta;
      return !h || h.fecha >= desde;
    }
    const fin = e.inicio.todoElDia ? sumarDiasStr(e.inicio.fecha, e.dias) : sumarDiasStr(e.inicio.fecha, Math.ceil(e.duracionMs / 86400000) + 1);
    return fin >= desde;
  });
}
