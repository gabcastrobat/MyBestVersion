// GET /api/tienda/buscar?q=jean%20hombre → { deals: [...] }
// Puente hacia Pilas (pilasofertas.vercel.app): su API no manda cabeceras CORS, así
// que el navegador (versión web) no puede llamarla directo. Solo ropa.

const TIENDA = "https://pilasofertas.vercel.app/api/search";

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 80);
  if (q.length < 2) return Response.json({ error: "Falta la búsqueda." }, { status: 400 });
  try {
    const res = await fetch(`${TIENDA}?q=${encodeURIComponent(q)}&cat=ropa`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return Response.json({ error: `La tienda respondió ${res.status}.` }, { status: 502 });
    const datos = await res.json();
    return Response.json(
      { query: q, deals: Array.isArray(datos?.deals) ? datos.deals : [], fetchedAt: datos?.fetchedAt ?? null },
      { headers: { "Cache-Control": "public, max-age=900" } },
    );
  } catch {
    return Response.json({ error: "No se pudo consultar la tienda." }, { status: 502 });
  }
}
