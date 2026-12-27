// Datos para los widgets de la pantalla de inicio.
//  POST con la sesión de la app → dirección personal del widget (solo sirve para leerlo).
//  GET ?k=llave                 → juegos de los equipos, peleadores y pilotos que sigue esa persona.
import { adminClient, cors, json } from "../_shared/db.ts";
import { widgetFeed, widgetKey, widgetUser } from "../_shared/widget.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = adminClient();
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  try {
    if (req.method === "POST") {
      const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data } = await db.auth.getUser(jwt);
      if (!data?.user) return json({ error: "Inicia sesión para usar el widget." }, 401);
      return json({ url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/widget?k=${await widgetKey(data.user.id, secret)}` });
    }
    const uid = await widgetUser(new URL(req.url).searchParams.get("k"), secret);
    const feed = uid && await widgetFeed(db, uid);
    if (!feed) return json({ error: "Abre Sports Picks y vuelve a copiar el código del widget." }, 401);
    return json(feed);
  } catch (e) {
    console.error("widget", e);
    return json({ error: "No se pudieron leer los juegos." }, 500);
  }
});
