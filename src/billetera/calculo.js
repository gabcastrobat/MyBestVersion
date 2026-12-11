// Cuentas de la billetera (JS puro, se prueba con `npm run test:billetera`).
//
// Modelo, parecido a una billetera digital con bolsillos:
//
//   disponible = base + Σ ingresos − Σ gastos del disponible − Σ plata en bolsillos
//   total      = disponible + Σ plata en bolsillos
//
// Un gasto con `bolsilloId` se pagó desde ese bolsillo: baja el bolsillo, no
// el disponible. Si el bolsillo ya no existe, cuenta como del disponible.
//
// - `base` es el ajuste del saldo: cuando dices "hoy tengo $X", base se
//   mueve para que el disponible dé X. Así los gastos viejos que registraste
//   sin ingresos no te dejan en negativo para siempre.
// - El saldo de un bolsillo NO se guarda: sale de sus movimientos
//   (guardar suma, sacar resta). Así nunca se descuadra, y borrar un
//   bolsillo devuelve su plata al disponible solo.

const num = (n) => {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
};

const sumar = (lista) => lista.reduce((s, x) => s + num(x.monto), 0);

/** Saldo de un bolsillo: guardado − sacado − gastos pagados desde él. */
export function saldoBolsillo(bolsilloId, movimientos = [], gastos = []) {
  let saldo = 0;
  for (const m of movimientos) {
    if (m.bolsilloId !== bolsilloId) continue;
    saldo += m.tipo === "sacar" ? -num(m.monto) : num(m.monto);
  }
  for (const g of gastos) if (g.bolsilloId === bolsilloId) saldo -= num(g.monto);
  return redondear(saldo);
}

/**
 * Los tres números de arriba de la pantalla.
 * @param {{base?: number, ingresos?: any[], bolsillos?: any[], movimientos?: any[]}} billetera
 * @param {any[]} gastos
 * @returns {{ disponible: number, enBolsillos: number, total: number }}
 */
export function saldos(billetera, gastos = []) {
  const { base = 0, ingresos = [], bolsillos = [], movimientos = [] } = billetera ?? {};
  const ids = new Set(bolsillos.map((b) => b.id));
  // Movimientos de bolsillos que ya no existen no cuentan (por si quedó
  // alguno huérfano tras sincronizar)
  const vivos = movimientos.filter((m) => ids.has(m.bolsilloId));
  const deBolsillo = gastos.filter((g) => ids.has(g.bolsilloId));
  const delDisponible = gastos.filter((g) => !ids.has(g.bolsilloId));
  // Lo que pasó del disponible a los bolsillos (guardado − sacado)
  const guardadoNeto = vivos.reduce(
    (s, m) => s + (m.tipo === "sacar" ? -num(m.monto) : num(m.monto)),
    0,
  );
  // Lo que queda en los bolsillos tras pagar gastos desde ellos
  const enBolsillos = redondear(guardadoNeto - sumar(deBolsillo));
  const disponible = redondear(num(base) + sumar(ingresos) - sumar(delDisponible) - guardadoNeto);
  return { disponible, enBolsillos, total: redondear(disponible + enBolsillos) };
}

/** Base nueva para que el disponible quede exactamente en `objetivo`. */
export function baseParaDisponible(billetera, gastos, objetivo) {
  const { disponible } = saldos(billetera, gastos);
  return redondear(num(billetera?.base) + (num(objetivo) - disponible));
}

/**
 * ¿Se puede mover esta plata? Devuelve un mensaje de error o null.
 * - guardar: no más de lo disponible
 * - sacar / pagar: no más de lo que tiene el bolsillo
 */
export function errorMovimiento({ tipo, monto, disponible, saldo }) {
  const m = num(monto);
  if (!(m > 0)) return "El monto debe ser mayor que 0";
  if (tipo === "guardar" && m > disponible + 0.001)
    return disponible > 0
      ? `Solo tienes ${pesos(disponible)} disponibles`
      : "No tienes plata disponible. Registra un ingreso o ajusta tu saldo";
  if ((tipo === "sacar" || tipo === "pagar") && m > saldo + 0.001)
    return `El bolsillo solo tiene ${pesos(saldo)}`;
  return null;
}

/** Avance hacia la meta, de 0 a 1 (null si el bolsillo no tiene meta). */
export function avanceMeta(saldo, meta) {
  const objetivo = num(meta);
  if (!(objetivo > 0)) return null;
  return Math.max(0, Math.min(1, num(saldo) / objetivo));
}

/**
 * Ingresos y gastos entre `desde` (incluido) y `hasta` (excluido), "YYYY-MM-DD".
 * `diaDe` convierte el ISO de cada registro a "YYYY-MM-DD" local.
 */
export function flujo(ingresos, gastos, desde, hasta, diaDe) {
  const enRango = (x) => {
    const f = diaDe(x.fecha);
    return f >= desde && f < hasta;
  };
  const entra = redondear(sumar(ingresos.filter(enRango)));
  const sale = redondear(sumar(gastos.filter(enRango)));
  return { entra, sale, neto: redondear(entra - sale) };
}

/**
 * Lista mezclada de lo último que pasó: ingresos (+), gastos (−) y
 * movimientos de bolsillos, del más nuevo al más viejo.
 */
export function ultimosMovimientos(billetera, gastos = [], limite = 8) {
  const { ingresos = [], bolsillos = [], movimientos = [] } = billetera ?? {};
  const nombre = new Map(bolsillos.map((b) => [b.id, b]));
  const todos = [
    ...ingresos.map((i) => ({
      clave: `i-${i.id}`,
      tipo: "ingreso",
      texto: i.descripcion,
      detalle: i.categoria,
      monto: num(i.monto),
      fecha: i.fecha,
      registro: i,
    })),
    ...gastos.map((g) => ({
      clave: `g-${g.id}`,
      tipo: "gasto",
      texto: g.descripcion,
      detalle: nombre.has(g.bolsilloId)
        ? `${g.categoria} · de ${nombre.get(g.bolsilloId).nombre}`
        : g.categoria,
      monto: -num(g.monto),
      fecha: g.fecha,
      registro: g,
    })),
    ...movimientos
      .filter((m) => nombre.has(m.bolsilloId))
      .map((m) => {
        const b = nombre.get(m.bolsilloId);
        return {
          clave: `m-${m.id}`,
          tipo: m.tipo,
          texto: m.tipo === "sacar" ? `Sacaste de ${b.nombre}` : `Guardaste en ${b.nombre}`,
          detalle: "Bolsillo",
          monto: num(m.monto),
          fecha: m.fecha,
          bolsillo: b,
        };
      }),
  ];
  return todos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, limite);
}

// Pesos colombianos sin decimales: 1500000 → "$1.500.000"
export function pesos(n) {
  const v = Math.round(num(n));
  const signo = v < 0 ? "-" : "";
  return `${signo}$${Math.abs(v).toLocaleString("es-CO")}`;
}

// Evita colas de coma flotante (0.1 + 0.2) al sumar montos con centavos
function redondear(n) {
  return Math.round(n * 100) / 100;
}
