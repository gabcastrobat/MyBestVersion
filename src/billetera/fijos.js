// Gastos fijos (arriendo, Netflix, plan del celular...): JS puro, se prueba
// con `npm run test:billetera`.
//
// Un fijo dice "cada mes, el día N, pago $X". `ultimoMes` ("YYYY-MM") es el
// último mes que ya quedó registrado como gasto; al abrir la app se
// registran solos los meses que faltan cuyo día ya llegó.

// Máximo de meses hacia atrás que se ponen al día (si pasaste mucho sin abrir la app)
export const MAX_MESES_ATRAS = 12;

const mesDe = (fecha) => fecha.slice(0, 7);

/** "2026-12" + n meses → "YYYY-MM" */
export function sumarMes(mes, n) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Día `dia` del mes "YYYY-MM" en "YYYY-MM-DD"; si el mes es más corto, su último día. */
export function fechaDelMes(dia, mes) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  const d = Math.min(Math.max(1, Math.round(Number(dia) || 1)), ultimo);
  return `${mes}-${String(d).padStart(2, "0")}`;
}

/** Id del gasto que registra el fijo ese mes: el mismo en todos los celulares. */
export const idGastoFijo = (fijoId, mes) => `fijo-${fijoId}-${mes}`;

/**
 * Meses que este fijo debe registrar a la fecha `hoy` ("YYYY-MM-DD"):
 * [{ mes, fecha }] de más viejo a más nuevo.
 */
export function pendientesFijo(fijo, hoy) {
  const actual = mesDe(hoy);
  const desde = fijo.ultimoMes ? sumarMes(fijo.ultimoMes, 1) : actual;
  const tope = sumarMes(actual, -(MAX_MESES_ATRAS - 1));
  let mes = desde < tope ? tope : desde;
  const lista = [];
  while (mes <= actual) {
    const fecha = fechaDelMes(fijo.dia, mes);
    if (fecha <= hoy) lista.push({ mes, fecha });
    mes = sumarMes(mes, 1);
  }
  return lista;
}

/** Próxima fecha de pago aún sin registrar ("YYYY-MM-DD"). */
export function proximaFecha(fijo, hoy) {
  const actual = mesDe(hoy);
  const siguiente = fijo.ultimoMes ? sumarMes(fijo.ultimoMes, 1) : actual;
  return fechaDelMes(fijo.dia, siguiente > actual ? siguiente : actual);
}

/**
 * `ultimoMes` de un fijo nuevo. Si el día de este mes ya pasó, depende de si
 * ya lo pagaste: sí → este mes queda hecho; no → se registra al guardar.
 */
export function ultimoMesAlCrear(dia, hoy, yaPagado) {
  const actual = mesDe(hoy);
  const yaLlego = fechaDelMes(dia, actual) <= hoy;
  return yaLlego && yaPagado ? actual : sumarMes(actual, -1);
}

/** Suma de lo que se paga cada mes en fijos. */
export function totalMensual(fijos = []) {
  return fijos.reduce((s, f) => s + (Number(f.monto) || 0), 0);
}
