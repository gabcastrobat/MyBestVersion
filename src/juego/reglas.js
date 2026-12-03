// Reglas del juego (gamificación estilo Habitica). JS puro: no toca
// AsyncStorage ni React, así se puede probar con `node scripts/probar-juego.mjs`.
//
// La idea en una línea: cumplir da XP y oro; dejar de cumplir un hábito
// diario quita vida (HP). Con la XP subes de nivel; con el oro compras
// recompensas que tú mismo defines. Si la vida llega a 0 no se pierde el
// nivel (versión "suave"): se pierde la mitad del oro y la XP del nivel.
//
// Todas las funciones que cambian el personaje devuelven
// { personaje, efecto } y NUNCA modifican el objeto que reciben.
// `efecto` es lo que la app muestra en el aviso: { xp, oro, hp, subioNivel,
// bajoNivel, murio, logros: [...] }.

import { diaAnterior, diaSemana, fechaLocal, inicioSemana } from "../utils/fechas.js";
import { conJefeDeLaSemana, PREMIO_JEFE } from "./jefe.js";
import { revisarLogros } from "./logros.js";

export const HP_MAX = 50;

// Cuánto da cada acción. Las de comida son pequeñas a propósito: registrar
// es un hábito de constancia, no una competencia de cuántas cosas comes.
export const RECOMPENSAS = {
  habito_completo: { xp: 10, oro: 5 },
  habito_minimo: { xp: 5, oro: 2 },
  tarea_Alta: { xp: 15, oro: 8 },
  tarea_Media: { xp: 10, oro: 5 },
  tarea_Baja: { xp: 6, oro: 3 },
  entreno: { xp: 15, oro: 8 },
  comida: { xp: 4, oro: 2 },
  agua_meta: { xp: 10, oro: 5 },
  ayuno: { xp: 20, oro: 10 },
  peso: { xp: 3, oro: 1 },
  metas_comida: { xp: 5, oro: 0 },
  victoria: { xp: 8, oro: 4 },
  bitacora: { xp: 8, oro: 4 },
  enfoque: { xp: 8, oro: 4 },
};

// Topes diarios por familia de premio (el prefijo de la clave, "tarea:...").
// Sin tope se podía crear, completar y borrar tareas sin fin para subir de
// nivel. Pasado el tope la acción sigue contando para ti, pero sin XP ni oro.
export const TOPE_DIARIO = { tarea: 10, victoria: 5, bitacora: 1, enfoque: 6 };

const NOMBRE_TOPE = {
  tarea: "tareas",
  victoria: "victorias rápidas",
  bitacora: "bitácoras",
  enfoque: "sesiones de enfoque",
};

/** Premios de esta familia ya dados el día `fecha` (claves "familia:id:fecha"). */
export function premiosDelDia(p, familia, fecha) {
  return Object.keys(p.otorgados).filter(
    (k) => k.startsWith(`${familia}:`) && k.endsWith(`:${fecha}`),
  ).length;
}

// Comidas que dan recompensa por día. Registrar la 7.ª sigue sirviendo para
// tus números, pero ya no da XP (así no se "farmea" registrando de más).
export const MAX_COMIDAS_CON_PREMIO = 6;

// Vida que quita un hábito diario que no hiciste.
export const DANO = { normal: 5, ancla: 7 };

// Fórmula de Habitica para la XP que pide cada nivel: crece suave al
// principio (150 para el 1→2) y cada vez un poco más.
export function xpParaSubir(nivel) {
  return Math.round((nivel * nivel * 0.25 + 10 * nivel + 139.75) / 10) * 10;
}

/**
 * Multiplicador por racha: hasta +50 % con 30 días seguidos.
 * Habitica premia las rachas; aquí sin pasarse para que no sea injusto
 * empezar de cero.
 */
export function bonoRacha(racha) {
  return 1 + Math.min(Math.max(racha, 0), 30) / 60;
}

export const CONTADORES_INICIALES = {
  habitos: 0,
  tareas: 0,
  entrenos: 0,
  comidas: 0,
  aguaMetas: 0,
  ayunos: 0,
  pesos: 0,
  diasPerfectos: 0,
  canjes: 0,
  pociones: 0,
  muertes: 0,
  victorias: 0,
  bitacoras: 0,
  jefes: 0,
  enfoques: 0,
};

// Recompensas que trae la tienda desde el inicio. El usuario agrega las suyas
// (ej: "1 capítulo de serie — 20 oro"), igual que en Habitica.
export const RECOMPENSAS_TIENDA_INICIALES = [
  {
    id: "r-serie",
    nombre: "Un capítulo de serie",
    costo: 20,
    icono: "tv-outline",
  },
  {
    id: "r-antojo",
    nombre: "Un antojo sin culpa",
    costo: 40,
    icono: "ice-cream-outline",
  },
  {
    id: "r-juego",
    nombre: "1 hora de videojuegos",
    costo: 50,
    icono: "game-controller-outline",
  },
];

// Poción de vida: siempre disponible en la tienda (no se puede borrar).
export const POCION = {
  id: "pocion",
  nombre: "Poción de vida",
  costo: 25,
  cura: 15,
  icono: "flask-outline",
};

export function personajeInicial(ahora = new Date()) {
  return {
    version: 1,
    nivel: 1,
    xp: 0,
    oro: 0,
    hp: HP_MAX,
    hpMax: HP_MAX,
    // Último día ya "cerrado" (revisado para quitar vida). Arranca en ayer:
    // nadie pierde vida por días anteriores a instalar la actualización.
    ultimoCierre: diaAnterior(fechaLocal(ahora)),
    // Racha global: días seguidos con al menos una cosa cumplida
    racha: 0,
    mejorRacha: 0,
    ultimoDiaActivo: null,
    // Modo descanso (la "Posada" de Habitica): mientras está activo, los
    // hábitos no hechos no quitan vida. Para días de enfermedad o viaje.
    descanso: false,
    // "tipo:refId:fecha" → lo que se dio. Sirve para deshacer al desmarcar
    // y para no premiar dos veces lo mismo.
    otorgados: {},
    contadores: { ...CONTADORES_INICIALES },
    logros: {}, // id → fecha ISO en que se desbloqueó
    tienda: RECOMPENSAS_TIENDA_INICIALES.map((r) => ({ ...r })),
    canjes: [], // [{ id, nombre, costo, fecha }] (últimos 50)
    // Jefe semanal (ver jefe.js): el de esta semana y cómo terminó el anterior
    jefe: null,
    jefeAnterior: null,
    historial: [], // [{ id, fecha, texto, xp, oro, hp }] (últimos 60)
  };
}

/** Completa campos que falten (datos de una versión anterior o de la nube). */
export function normalizar(p) {
  const base = personajeInicial();
  return {
    ...base,
    ...p,
    contadores: { ...CONTADORES_INICIALES, ...(p?.contadores ?? {}) },
    otorgados: p?.otorgados ?? {},
    logros: p?.logros ?? {},
    tienda: Array.isArray(p?.tienda) ? p.tienda : base.tienda,
    canjes: Array.isArray(p?.canjes) ? p.canjes : [],
    historial: Array.isArray(p?.historial) ? p.historial : [],
  };
}

function nuevoId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function efectoVacio() {
  return {
    xp: 0,
    oro: 0,
    hp: 0,
    subioNivel: 0,
    bajoNivel: 0,
    murio: false,
    logros: [],
  };
}

function anotar(p, texto, { xp = 0, oro = 0, hp = 0 }, ahora) {
  const item = {
    id: nuevoId(),
    fecha: ahora.toISOString(),
    texto,
    xp,
    oro,
    hp,
  };
  return [item, ...p.historial].slice(0, 60);
}

// Suma (o resta) XP y resuelve las subidas y bajadas de nivel.
// Subir de nivel rellena la vida, como en Habitica.
function aplicarXp(p, delta, efecto) {
  let { nivel, xp, hp } = p;
  xp += delta;
  while (xp >= xpParaSubir(nivel)) {
    xp -= xpParaSubir(nivel);
    nivel++;
    hp = p.hpMax;
    efecto.subioNivel++;
  }
  // Desmarcar algo puede devolverte al nivel anterior
  while (xp < 0 && nivel > 1) {
    nivel--;
    xp += xpParaSubir(nivel);
    efecto.bajoNivel++;
  }
  if (xp < 0) xp = 0;
  return { ...p, nivel, xp, hp };
}

/**
 * La XP ganada le pega al jefe de la semana. Si lo vence: premio extra.
 * `efecto.jefe` = { nombre, dano, hp, hpMax, vencido }.
 */
function golpearJefe(p, clave, dano, efecto, ahora) {
  if (dano <= 0) return p;
  let r = conJefeDeLaSemana(p, ahora);
  const jefe = r.jefe;
  if (jefe.vencidoEn) return r;
  const golpe = Math.min(dano, jefe.hp);
  const hp = jefe.hp - golpe;
  const vencido = hp <= 0;
  r = {
    ...r,
    jefe: {
      ...jefe,
      hp,
      golpes: { ...jefe.golpes, [clave]: golpe },
      vencidoEn: vencido ? ahora.toISOString() : null,
    },
  };
  efecto.jefe = { nombre: jefe.nombre, dano: golpe, hp, hpMax: jefe.hpMax, vencido };
  if (vencido) {
    r = aplicarXp(r, PREMIO_JEFE.xp, efecto);
    r.oro += PREMIO_JEFE.oro;
    efecto.xp += PREMIO_JEFE.xp;
    efecto.oro += PREMIO_JEFE.oro;
    r.contadores = { ...r.contadores, jefes: (r.contadores.jefes ?? 0) + 1 };
    r.historial = anotar(r, `Venciste a ${jefe.nombre}`, PREMIO_JEFE, ahora);
  }
  return r;
}

// Racha global: cuenta días distintos con algo cumplido.
function actualizarRacha(p, fecha) {
  if (p.ultimoDiaActivo === fecha) return p;
  const seguida = p.ultimoDiaActivo === diaAnterior(fecha);
  const racha = seguida ? p.racha + 1 : 1;
  return {
    ...p,
    racha,
    mejorRacha: Math.max(p.mejorRacha, racha),
    ultimoDiaActivo: fecha,
  };
}

function conLogros(p, efecto, ahora) {
  const nuevos = revisarLogros(p);
  if (nuevos.length === 0) return p;
  let r = { ...p, logros: { ...p.logros } };
  for (const l of nuevos) {
    r.logros[l.id] = ahora.toISOString();
    r.oro += l.oro;
    efecto.oro += l.oro;
    efecto.logros.push(l);
    r.historial = anotar(r, `Logro: ${l.nombre}`, { oro: l.oro }, ahora);
  }
  return r;
}

/**
 * Da la recompensa de una acción.
 *
 * @param {object} p          personaje actual
 * @param {string} clave      única por acción y día: "habito:<id>:<fecha>"
 * @param {object} accion     { tipo, texto, contador?, racha? }
 *   - tipo: clave de RECOMPENSAS ("habito_completo", "tarea_Alta", ...)
 *   - contador: qué contador sube (ej: "habitos")
 *   - racha: racha del hábito, para el bono
 * Si la clave ya se había premiado, no hace nada (efecto vacío).
 */
export function otorgar(p, clave, accion, ahora = new Date()) {
  const efecto = efectoVacio();
  if (p.otorgados[clave]) return { personaje: p, efecto };
  const base = RECOMPENSAS[accion.tipo];
  if (!base) return { personaje: p, efecto };

  // Tope diario de la familia (la fecha es lo último de la clave)
  const familia = clave.split(":")[0];
  const tope = TOPE_DIARIO[familia];
  if (tope !== undefined) {
    const fecha = clave.slice(clave.lastIndexOf(":") + 1);
    if (premiosDelDia(p, familia, fecha) >= tope) {
      efecto.tope = `Llegaste al tope de ${tope} ${NOMBRE_TOPE[familia]} con premio por hoy`;
      return { personaje: p, efecto };
    }
  }

  const mult = bonoRacha(accion.racha ?? 0);
  const xp = Math.round(base.xp * mult);
  const oro = Math.round(base.oro * mult);

  let r = aplicarXp(p, xp, efecto);
  r.oro = p.oro + oro;
  efecto.xp = xp;
  efecto.oro = oro;
  r.otorgados = {
    ...p.otorgados,
    [clave]: { xp, oro, contador: accion.contador ?? null },
  };
  if (accion.contador) {
    r.contadores = {
      ...p.contadores,
      [accion.contador]: (p.contadores[accion.contador] ?? 0) + 1,
    };
  }
  r = actualizarRacha(r, fechaLocal(ahora));
  r.historial = anotar(r, accion.texto, { xp, oro }, ahora);
  r = golpearJefe(r, clave, xp, efecto, ahora);
  r = conLogros(r, efecto, ahora);
  return { personaje: r, efecto };
}

/**
 * Deshace una recompensa (cuando desmarcas por error). Quita exactamente lo
 * que se dio; el oro no baja de 0. Si no se había dado, no hace nada.
 */
export function revertir(p, clave, texto, ahora = new Date()) {
  const efecto = efectoVacio();
  const dado = p.otorgados[clave];
  if (!dado) return { personaje: p, efecto };

  let r = aplicarXp(p, -dado.xp, efecto);
  const oroQuitado = Math.min(dado.oro, p.oro);
  r.oro = p.oro - oroQuitado;
  efecto.xp = -dado.xp;
  efecto.oro = -oroQuitado;
  const otorgados = { ...p.otorgados };
  delete otorgados[clave];
  r.otorgados = otorgados;
  if (dado.contador) {
    r.contadores = {
      ...p.contadores,
      [dado.contador]: Math.max(0, (p.contadores[dado.contador] ?? 0) - 1),
    };
  }
  r.historial = anotar(
    r,
    `Deshecho: ${texto}`,
    { xp: -dado.xp, oro: -oroQuitado },
    ahora,
  );
  // El jefe recupera lo que le quitó esa acción (si sigue en pie y es de
  // esta semana; un jefe vencido se queda vencido)
  const jefe = r.jefe;
  const golpe = jefe?.golpes?.[clave];
  if (golpe && !jefe.vencidoEn && jefe.semana === inicioSemana(ahora)) {
    const golpes = { ...jefe.golpes };
    delete golpes[clave];
    r.jefe = { ...jefe, hp: Math.min(jefe.hpMax, jefe.hp + golpe), golpes };
    efecto.jefe = { nombre: jefe.nombre, dano: -golpe, hp: r.jefe.hp, hpMax: jefe.hpMax, vencido: false };
  }
  return { personaje: r, efecto };
}

/**
 * Quita vida. Si llega a 0, "muerte suave": vida llena otra vez, pierdes la
 * mitad del oro y la XP del nivel actual. El nivel se conserva.
 */
export function danar(p, cantidad, texto, ahora = new Date()) {
  const efecto = efectoVacio();
  if (cantidad <= 0) return { personaje: p, efecto };
  let r = { ...p, hp: p.hp - cantidad };
  efecto.hp = -cantidad;
  r.historial = anotar(r, texto, { hp: -cantidad }, ahora);
  if (r.hp <= 0) {
    const oroPerdido = Math.ceil(r.oro / 2);
    efecto.murio = true;
    efecto.oro -= oroPerdido;
    efecto.xp -= r.xp;
    r = {
      ...r,
      hp: r.hpMax,
      oro: r.oro - oroPerdido,
      xp: 0,
      contadores: { ...r.contadores, muertes: r.contadores.muertes + 1 },
    };
    r.historial = anotar(
      r,
      "Te quedaste sin vida: perdiste la mitad del oro y la XP del nivel",
      { oro: -oroPerdido },
      ahora,
    );
    r = conLogros(r, efecto, ahora);
  }
  return { personaje: r, efecto };
}

/**
 * ¿El hábito "tocaba" ese día, de modo que no hacerlo cuenta como fallo?
 * - Con días fijos (ej: lunes, miércoles y viernes): solo esos días.
 * - Sin días fijos: solo los diarios (meta de 7). Los de "3 veces por
 *   semana" no castigan un día suelto.
 */
export function tocaElDia(h, fecha) {
  if (h.estado !== "activo") return false;
  if (h.diasProgramados?.length) return h.diasProgramados.includes(diaSemana(fecha));
  return (h.metaSemanal ?? 7) >= 7;
}

/**
 * Hábitos que tocaban en `fecha`, no se cumplieron y ya existían ese día.
 */
export function habitosFallados(habitos, fecha) {
  return habitos.filter((h) => {
    if (!tocaElDia(h, fecha)) return false;
    if (h.dias?.[fecha]) return false;
    // El id empieza con el momento en que se creó (Date.now())
    const creado = Number(String(h.id).split("-")[0]);
    if (Number.isFinite(creado) && creado > 1e12) {
      if (fechaLocal(new Date(creado)) >= fecha) return false;
    }
    return true;
  });
}

/**
 * Cierre de días (el "cron" de Habitica). Revisa cada día completo que pasó
 * desde el último cierre (máximo 7, para no castigar de golpe si no abriste
 * la app en un mes) y quita vida por cada hábito diario no cumplido.
 * También limpia `otorgados` viejos.
 *
 * @param {object} p
 * @param {object[]} habitos  plan.habitos
 * @param {object} extra      { diaPerfecto: (fecha) => boolean }
 */
export function cerrarDias(p, habitos, extra = {}, ahora = new Date()) {
  const ayer = diaAnterior(fechaLocal(ahora));
  const efecto = efectoVacio();
  if (!p.ultimoCierre || p.ultimoCierre >= ayer) {
    return {
      personaje: p.ultimoCierre ? p : { ...p, ultimoCierre: ayer },
      efecto,
      dias: [],
    };
  }

  // Días pendientes, del más viejo al más nuevo
  const dias = [];
  for (let f = ayer; f > p.ultimoCierre && dias.length < 7; f = diaAnterior(f))
    dias.unshift(f);

  let r = p;
  const resumen = [];
  for (const fecha of dias) {
    const fallados = habitosFallados(habitos, fecha);
    // En descanso se revisan los días (y se cuentan los perfectos), pero no
    // se quita vida.
    const dano = r.descanso
      ? 0
      : fallados.reduce((s, h) => s + (h.ancla ? DANO.ancla : DANO.normal), 0);
    if (dano > 0) {
      const nombres = fallados.map((h) => h.nombre).join(", ");
      const res = danar(r, dano, `${fecha}: no hiciste ${nombres}`, ahora);
      r = res.personaje;
      efecto.hp += res.efecto.hp;
      efecto.oro += res.efecto.oro;
      efecto.xp += res.efecto.xp;
      efecto.murio = efecto.murio || res.efecto.murio;
      efecto.logros.push(...res.efecto.logros);
    }
    const diarios = habitos.filter((h) => tocaElDia(h, fecha));
    const perfecto =
      diarios.length > 0 &&
      fallados.length === 0 &&
      (extra.diaPerfecto?.(fecha) ?? true);
    if (perfecto) {
      r = {
        ...r,
        contadores: {
          ...r.contadores,
          diasPerfectos: r.contadores.diasPerfectos + 1,
        },
      };
      r = conLogros(r, efecto, ahora);
    }
    resumen.push({
      fecha,
      fallados: fallados.map((h) => h.nombre),
      dano,
      perfecto,
      descanso: !!r.descanso,
    });
  }

  // Lo otorgado hace más de 3 días ya no se puede desmarcar: se olvida
  const limite = diaAnterior(diaAnterior(diaAnterior(ayer)));
  const otorgados = Object.fromEntries(
    Object.entries(r.otorgados).filter(
      ([clave]) => (clave.split(":").pop() ?? "") >= limite,
    ),
  );

  return {
    personaje: { ...r, otorgados, ultimoCierre: ayer },
    efecto,
    dias: resumen,
  };
}

/** Activa o desactiva el modo descanso. */
export function cambiarDescanso(p, activo, ahora = new Date()) {
  const efecto = efectoVacio();
  if (!!p.descanso === !!activo) return { personaje: p, efecto };
  const r = { ...p, descanso: !!activo };
  r.historial = anotar(
    r,
    activo ? "Modo descanso activado" : "Modo descanso desactivado",
    {},
    ahora,
  );
  return { personaje: r, efecto };
}

/** Compra algo de la tienda. Lanza un error si no alcanza el oro. */
export function canjear(p, recompensaId, ahora = new Date()) {
  const efecto = efectoVacio();
  const esPocion = recompensaId === POCION.id;
  const rec = esPocion ? POCION : p.tienda.find((t) => t.id === recompensaId);
  if (!rec) throw new Error("Esa recompensa ya no existe.");
  if (p.oro < rec.costo) {
    throw new Error(
      `Te faltan ${rec.costo - p.oro} de oro para "${rec.nombre}".`,
    );
  }
  if (esPocion && p.hp >= p.hpMax) throw new Error("Tu vida ya está llena.");

  let r = { ...p, oro: p.oro - rec.costo };
  efecto.oro = -rec.costo;
  if (esPocion) {
    const cura = Math.min(POCION.cura, p.hpMax - p.hp);
    r.hp = p.hp + cura;
    efecto.hp = cura;
    r.contadores = { ...p.contadores, pociones: p.contadores.pociones + 1 };
  } else {
    r.contadores = { ...p.contadores, canjes: p.contadores.canjes + 1 };
  }
  r.canjes = [
    {
      id: nuevoId(),
      nombre: rec.nombre,
      costo: rec.costo,
      fecha: ahora.toISOString(),
    },
    ...p.canjes,
  ].slice(0, 50);
  r.historial = anotar(
    r,
    `Canjeaste: ${rec.nombre}`,
    { oro: -rec.costo, hp: efecto.hp },
    ahora,
  );
  r = conLogros(r, efecto, ahora);
  return { personaje: r, efecto };
}

/** Título según el nivel (como las "clases" de Habitica, pero sin elegir). */
export function titulo(nivel) {
  if (nivel >= 50) return "Leyenda";
  if (nivel >= 30) return "Maestro";
  if (nivel >= 20) return "Campeón";
  if (nivel >= 10) return "Guerrero";
  if (nivel >= 5) return "Aprendiz";
  return "Novato";
}
