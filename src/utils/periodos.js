// Periodos Día / Semana / Mes para las listas de plata (gastos e ingresos).
import { fechaLocal, hoy, inicioSemana, sumarDias } from "./fechas";

export const VISTAS = ["Día", "Semana", "Mes"];

// "YYYY-MM-DD" → Date a medianoche local
export function aDate(fecha) {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(a, m - 1, d);
}

// Solo la primera letra en mayúscula ("Diciembre de 2026", no "De")
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Rango del periodo que se está viendo. `desplazamiento` 0 = el actual,
 * -1 = el anterior, etc. Devuelve { desde, hasta } en "YYYY-MM-DD"
 * (hasta = primer día que YA NO entra) y el texto para mostrar.
 */
export function periodo(vista, desplazamiento) {
  if (vista === "Día") {
    const desde = sumarDias(hoy(), desplazamiento);
    const texto =
      desplazamiento === 0
        ? "Hoy"
        : desplazamiento === -1
          ? "Ayer"
          : mayuscula(
              aDate(desde).toLocaleDateString("es-CO", {
                weekday: "short",
                day: "numeric",
                month: "short",
              }),
            );
    return { desde, hasta: sumarDias(desde, 1), texto };
  }
  if (vista === "Semana") {
    const desde = sumarDias(inicioSemana(), 7 * desplazamiento);
    const fin = sumarDias(desde, 6);
    const corto = (f) =>
      aDate(f).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
    const texto =
      desplazamiento === 0
        ? "Esta semana"
        : desplazamiento === -1
          ? "Semana pasada"
          : `${corto(desde)} – ${corto(fin)}`;
    return { desde, hasta: sumarDias(desde, 7), texto };
  }
  const base = new Date();
  const inicio = new Date(base.getFullYear(), base.getMonth() + desplazamiento, 1);
  const siguiente = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 1);
  const texto = mayuscula(
    inicio.toLocaleDateString("es-CO", { month: "long", year: "numeric" }),
  );
  return { desde: fechaLocal(inicio), hasta: fechaLocal(siguiente), texto };
}

// Fecha de un registro para la lista: en la vista Día solo la hora
export function formatFecha(isoString, vista) {
  const d = new Date(isoString);
  const hora = d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  if (vista === "Día") return hora;
  const dia = d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric" });
  return `${dia} · ${hora}`;
}

/**
 * Fecha ISO a guardar al registrar algo en el día `fecha` ("YYYY-MM-DD"):
 * hoy → ahora mismo; otro día → ese día a la misma hora que tenía
 * (`isoOriginal`, al editar) o al mediodía (nuevo).
 */
export function isoParaDia(fecha, isoOriginal) {
  if (isoOriginal) {
    const original = new Date(isoOriginal);
    if (fechaLocal(original) === fecha) return isoOriginal;
    const d = aDate(fecha);
    d.setHours(original.getHours(), original.getMinutes());
    return d.toISOString();
  }
  if (fecha === hoy()) return new Date().toISOString();
  const d = aDate(fecha);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}
