import { json } from "../../../src/server/http";
import { error, noAutorizado, usuarioDe } from "../../../src/server/auth";
import { fotosIaActivas, probarCorte } from "../../../src/server/cortes";
import { faltaAutorizacion, tieneAutorizacion } from "../../../src/server/legal";
import { ErrorIA } from "../../../src/server/gemini";
import {
  conUsoReservado,
  devolverImagen,
  LIMITE_DIARIO_IMAGENES,
  reservarImagen,
} from "../../../src/server/usoIa";

// POST /api/cortes/probar { imagen: base64 JPEG, corte: string, detalle?: string }
//   → { imagen: base64, mime: "image/png" | "image/jpeg", restantes: number }
// Tope propio de imágenes al día (generar cuesta mucho más que analizar).
// Ni la foto ni el resultado se guardan en el servidor.
//
// APAGADA por defecto: la app ya no la usa (arma un prompt para pegar en
// Gemini) y los modelos de imágenes no tienen capa gratis. Para prenderla,
// activa la facturación del proyecto en AI Studio y pon CORTES_FOTOS_IA=1 en
// el servidor (EAS → production).

const MAX_IMAGEN = 2_000_000;
const MAX_CORTE = 120;
const MAX_DETALLE = 300;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export async function POST(request: Request) {
  if (!fotosIaActivas()) {
    return error("El probador de fotos con IA está apagado en el servidor.", 503);
  }
  const usuario = await usuarioDe(request);
  if (!usuario) return noAutorizado();
  // Salud (comidas) y fotos de la cara: datos sensibles, art. 6 Ley 1581
  if (!(await tieneAutorizacion(usuario.id, "sensibles"))) return faltaAutorizacion("sensibles");

  let body: { imagen?: unknown; corte?: unknown; detalle?: unknown };
  try {
    body = await request.json();
  } catch {
    return error("JSON inválido.", 400);
  }

  const imagen =
    typeof body.imagen === "string"
      ? body.imagen.replace(/^data:[^,]+,/, "").replace(/\s/g, "")
      : "";
  // Saltos de línea fuera: el corte va citado dentro de la instrucción
  const corte =
    typeof body.corte === "string" ? body.corte.replace(/\s+/g, " ").trim() : "";
  const detalle =
    typeof body.detalle === "string"
      ? body.detalle.replace(/\s+/g, " ").trim().slice(0, MAX_DETALLE)
      : undefined;

  if (!imagen) return error("Manda una foto de tu cara.", 400);
  if (imagen.length > MAX_IMAGEN || !BASE64.test(imagen))
    return error("La foto es demasiado grande o no es válida.", 413);
  if (!corte) return error("Escribe qué corte quieres probar.", 400);
  if (corte.length > MAX_CORTE)
    return error(`Describe el corte en menos de ${MAX_CORTE} letras.`, 400);

  try {
    const hechas = await reservarImagen(usuario.id);
    if (hechas === null)
      return error(
        `Llegaste al límite de ${LIMITE_DIARIO_IMAGENES} pruebas de corte por hoy. Mañana puedes seguir.`,
        429,
      );
    // Si la IA falla (lanza) la imagen se devuelve: no se cobra el intento
    const resultado = await conUsoReservado(
      () => devolverImagen(usuario.id),
      () => probarCorte({ imagen, corte, detalle: detalle || undefined }),
    );
    return json({
      ...resultado,
      restantes: Math.max(0, LIMITE_DIARIO_IMAGENES - hechas),
    });
  } catch (e) {
    if (e instanceof ErrorIA) return error(e.message, e.status);
    console.log("Error probando corte:", e);
    return error("Error inesperado generando tu foto.", 500);
  }
}
