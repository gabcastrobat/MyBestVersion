// Igual que AsyncStorage, pero además sincroniza con la nube (ver sync/almacen.js)
import AsyncStorage from "../sync/almacen";
import * as reglas from "../juego/reglas";
import { crearCola } from "../utils/cola";

// El personaje (nivel, XP, oro, vida, logros, tienda) vive en UNA clave.
// Las reglas del juego están en src/juego/reglas.js (funciones puras); este
// archivo solo las aplica sobre lo guardado, en cola, y avisa a la pantalla.
//
// Lo llaman los otros storage (plan, tareas, comida) cuando cumples algo.
// Por eso NO importa ninguno de ellos: así no hay importaciones circulares.

const enSerie = crearCola();
const KEY = "personaje";

// ─── Avisos ("+10 XP · +5 oro") ─────────────────────────────────────────────
// Cualquier componente se suscribe con escucharJuego(fn) y recibe cada efecto.
const oyentes = new Set();

export function escucharJuego(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

function avisar(efecto, personaje) {
  const hayAlgo =
    efecto.xp ||
    efecto.oro ||
    efecto.hp ||
    efecto.subioNivel ||
    efecto.murio ||
    efecto.tope ||
    efecto.logros.length;
  if (!hayAlgo) return;
  for (const fn of oyentes) {
    try {
      fn(efecto, personaje);
    } catch {}
  }
}

// ─── Lectura y escritura ─────────────────────────────────────────────────────

export async function getPersonaje() {
  const data = await AsyncStorage.getItem(KEY);
  return data ? reglas.normalizar(JSON.parse(data)) : reglas.personajeInicial();
}

async function guardar(p) {
  await AsyncStorage.setItem(KEY, JSON.stringify(p));
}

// Aplica una regla (que devuelve { personaje, efecto }), guarda y avisa.
// La primera vez se guarda aunque no cambie nada: así queda fija la fecha
// del primer cierre y desde ahí empiezan a contar los días.
const aplicar = enSerie(async (regla, ...args) => {
  const yaExiste = (await AsyncStorage.getItem(KEY)) !== null;
  const actual = await getPersonaje();
  const { personaje, efecto, ...resto } = regla(actual, ...args);
  if (personaje !== actual || !yaExiste) await guardar(personaje);
  avisar(efecto, personaje);
  return { personaje, efecto, ...resto };
});

/**
 * Premia una acción. Nunca lanza: si algo falla, la acción principal (marcar
 * el hábito, guardar la comida) ya se hizo y no debe romperse por el juego.
 */
export async function premiar(clave, accion) {
  try {
    return await aplicar(reglas.otorgar, clave, accion);
  } catch (e) {
    console.log("Error dando recompensa:", e);
    return null;
  }
}

/** Deshace el premio de `clave` (al desmarcar). Nunca lanza. */
export async function quitarPremio(clave, texto) {
  try {
    return await aplicar(reglas.revertir, clave, texto);
  } catch (e) {
    console.log("Error quitando recompensa:", e);
    return null;
  }
}

/** Cierre de los días pasados (quita vida por hábitos diarios no cumplidos). */
export function cerrarDias(habitos, extra) {
  return aplicar(reglas.cerrarDias, habitos, extra);
}

/** Activa o desactiva el modo descanso (no quita vida mientras dure). */
export function cambiarDescanso(activo) {
  return aplicar(reglas.cambiarDescanso, activo);
}

/** Compra en la tienda. Lanza si no alcanza el oro (la pantalla lo muestra). */
export function canjear(recompensaId) {
  return aplicar(reglas.canjear, recompensaId);
}

// ─── Tienda (recompensas propias) ───────────────────────────────────────────

function validarRecompensa({ nombre, costo }) {
  const n = nombre?.trim();
  const c = Math.round(Number(costo));
  if (!n) throw new Error("Ponle un nombre a la recompensa.");
  if (!Number.isFinite(c) || c < 1 || c > 9999)
    throw new Error("El costo va de 1 a 9999 de oro.");
  return { nombre: n.slice(0, 60), costo: c };
}

export const crearRecompensa = enSerie(async (datos) => {
  const p = await getPersonaje();
  const v = validarRecompensa(datos);
  p.tienda = [
    ...p.tienda,
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...v,
      icono: datos.icono || "gift-outline",
    },
  ];
  await guardar(p);
  return p;
});

export const editarRecompensa = enSerie(async (id, datos) => {
  const p = await getPersonaje();
  const v = validarRecompensa(datos);
  p.tienda = p.tienda.map((t) =>
    t.id === id ? { ...t, ...v, icono: datos.icono || t.icono } : t,
  );
  await guardar(p);
  return p;
});

export const eliminarRecompensa = enSerie(async (id) => {
  const p = await getPersonaje();
  p.tienda = p.tienda.filter((t) => t.id !== id);
  await guardar(p);
  return p;
});
