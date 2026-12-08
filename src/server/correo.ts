// Envío de correos (códigos de verificación). SOLO servidor.
//
// Proveedores por API HTTP (funciona en EAS Hosting sin SMTP). Se usa el primero que
// tenga clave:
//   RESEND_API_KEY  → https://resend.com
//   BREVO_API_KEY   → https://brevo.com
// CORREO_REMITENTE = "MyBestVersion <no-responder@tudominio.com>" (verificado
// en el proveedor)
//
// En desarrollo (npx expo start) sin proveedor, el correo se imprime en la
// terminal del servidor para poder probar sin configurar nada.

export class ErrorCorreo extends Error {}

type Correo = { para: string; asunto: string; html: string; texto: string };

function remitente() {
  const r = process.env.CORREO_REMITENTE?.trim();
  if (!r) throw new ErrorCorreo("Falta CORREO_REMITENTE en el servidor.");
  const m = r.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return { completo: r, nombre: m?.[1] || "MyBestVersion", email: m?.[2] ?? r };
}

export async function enviarCorreo({ para, asunto, html, texto }: Correo) {
  const resend = process.env.RESEND_API_KEY;
  const brevo = process.env.BREVO_API_KEY;

  let res: Response;
  if (resend) {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: remitente().completo, to: [para], subject: asunto, html, text: texto }),
    });
  } else if (brevo) {
    const { nombre, email } = remitente();
    res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevo, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: nombre, email },
        to: [{ email: para }],
        subject: asunto,
        htmlContent: html,
        textContent: texto,
      }),
    });
  } else if (process.env.NODE_ENV === "development") {
    console.log(`\n[correo de prueba] Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return;
  } else {
    throw new ErrorCorreo(
      "El servidor no tiene configurado el envío de correos (falta RESEND_API_KEY o BREVO_API_KEY).",
    );
  }

  if (!res.ok) {
    const detalle = await res.text().catch(() => "");
    console.error("Error enviando correo:", res.status, detalle.slice(0, 300));
    throw new ErrorCorreo("No se pudo enviar el correo. Prueba de nuevo en un rato.");
  }
}
