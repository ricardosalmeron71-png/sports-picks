// Widget de Sports Picks para iPhone, con la app gratis Scriptable.
// El código que se copia en la app baja este archivo cada vez, así las mejoras llegan solas.
// Tiene que ser una sola función: el cargador la ejecuta con la dirección personal de los datos.
(async (url) => {
  const C = { bg: "#0B0F1A", bg2: "#161D31", text: "#F4F6FB", dim: "#9AA4BF", muted: "#6B7591", primary: "#22D3EE", live: "#EF4444" };
  const color = (hex) => new Color(hex);
  const fm = FileManager.local();
  const dir = fm.joinPath(fm.libraryDirectory(), "sports-picks");
  if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
  const saved = fm.joinPath(dir, "juegos.json");

  // Datos: los más nuevos; sin internet, los últimos guardados
  let feed = null, old = false, problem = "";
  try {
    const r = new Request(url);
    r.timeoutInterval = 10;
    const j = await r.loadJSON();
    if (j && Array.isArray(j.games)) {
      feed = j;
      fm.writeString(saved, JSON.stringify(j));
    } else problem = (j && j.error) || "No se pudieron leer los juegos.";
  } catch (_) {
    problem = "Sin conexión.";
  }
  if (!feed && problem === "Sin conexión." && fm.fileExists(saved)) {
    feed = JSON.parse(fm.readString(saved));
    old = true;
  }
  const games = feed ? feed.games : [];

  const image = async (src) => {
    if (!src) return null;
    const file = fm.joinPath(dir, src.replace(/[^a-z0-9]/gi, "_").slice(-90) + ".png");
    try {
      if (fm.fileExists(file)) return fm.readImage(file);
      const r = new Request(src);
      r.timeoutInterval = 5;
      const img = await r.loadImage();
      fm.writeImage(file, img);
      return img;
    } catch (_) {
      return null;
    }
  };

  const text = (box, value, size, col, bold) => {
    const t = box.addText(String(value));
    t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
    t.textColor = color(col);
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.6;
    return t;
  };
  const logo = async (box, side, size) => {
    const img = await image(side.l);
    if (!img) return;
    const i = box.addImage(img);
    i.imageSize = new Size(size, size);
  };
  const detailColor = (g) => (g.state === "live" ? C.live : g.state === "pre" ? C.primary : C.dim);
  const detail = (g) => (g.state === "live" ? "● " : "") + g.detail;
  const row = (box) => {
    const s = box.addStack();
    s.layoutHorizontally();
    s.centerAlignContent();
    return s;
  };

  const header = (w, small) => {
    const h = row(w);
    text(h, "🏆 " + (feed ? feed.title : "Sports Picks"), small ? 11 : 13, C.text, true);
    h.addSpacer();
    if (feed) text(h, (old ? "⚠︎ " : "") + feed.at, 10, C.muted);
  };

  /** Un juego en un renglón: equipos y marcador a la izquierda, estado a la derecha. */
  const line = async (w, g) => {
    const r = row(w);
    if (g.a && g.b) {
      for (const [k, side] of [g.a, g.b].entries()) {
        if (k) {
          r.addSpacer(6);
          text(r, side.s === "" ? (g.league === "ufc" || g.league === "boxing" ? "vs" : "@") : "-", 12, C.muted);
          r.addSpacer(6);
        }
        const lost = g.state === "final" && !side.w;
        if (!k) { await logo(r, side, 22); r.addSpacer(5); }
        if (k && side.s !== "") { text(r, side.s, 17, lost ? C.dim : C.text, true); r.addSpacer(5); }
        text(r, side.n, 14, lost ? C.dim : C.text, true);
        if (!k && side.s !== "") { r.addSpacer(5); text(r, side.s, 17, lost ? C.dim : C.text, true); }
        if (k) { r.addSpacer(5); await logo(r, side, 22); }
      }
    } else {
      text(r, g.emoji + " " + g.name, 13, C.text, true);
    }
    r.addSpacer();
    text(r, detail(g), 11, detailColor(g), g.state === "live");
  };

  /** Un juego grande, para el widget chico. */
  const big = async (w, g) => {
    text(w, g.emoji + " " + detail(g), 11, detailColor(g), true);
    w.addSpacer(6);
    if (!g.a || !g.b) {
      const t = text(w, g.name, 16, C.text, true);
      t.lineLimit = 3;
      return;
    }
    for (const side of [g.a, g.b]) {
      const lost = g.state === "final" && !side.w;
      const r = row(w);
      await logo(r, side, 28);
      r.addSpacer(7);
      text(r, side.n, 17, lost ? C.dim : C.text, true);
      r.addSpacer();
      if (side.s !== "") text(r, side.s, 24, lost ? C.dim : C.text, true);
      w.addSpacer(4);
    }
  };

  const family = config.widgetFamily || "large";
  const w = new ListWidget();
  const g = games[0];

  if (family === "accessoryInline") {
    w.addText(g ? g.emoji + " " + g.short : "Sin juegos próximos");
  } else if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const lines = !g ? ["🏆"] : g.a && g.b ? (g.a.s === "" ? [g.a.n, g.b.n] : [g.a.n + " " + g.a.s, g.b.n + " " + g.b.s]) : [g.emoji];
    for (const l of lines) {
      const t = w.addText(l);
      t.font = Font.boldSystemFont(12);
      t.minimumScaleFactor = 0.5;
      t.lineLimit = 1;
      t.centerAlignText();
    }
  } else if (family === "accessoryRectangular") {
    const lines = !g ? [problem || "Sin juegos próximos"] : [
      g.a && g.b && g.a.s !== "" ? `${g.a.n} ${g.a.s} - ${g.b.s} ${g.b.n}` : g.name,
      g.emoji + " " + g.detail,
      games[1] ? games[1].short : "",
    ];
    lines.filter(Boolean).forEach((l, i) => {
      const t = w.addText(l);
      t.font = i ? Font.systemFont(12) : Font.boldSystemFont(16);
      t.minimumScaleFactor = 0.6;
      t.lineLimit = 1;
    });
  } else {
    const bg = new LinearGradient();
    bg.colors = [color(C.bg2), color(C.bg)];
    bg.locations = [0, 1];
    w.backgroundGradient = bg;
    w.setPadding(13, 14, 13, 14);
    const small = family === "small";
    header(w, small);
    w.addSpacer(small ? 6 : 8);
    if (!g) {
      const t = text(w, problem || "No hay juegos próximos. Sigue a tus equipos en Sports Picks.", 13, C.dim);
      t.lineLimit = 4;
    } else if (small) {
      await big(w, g);
    } else {
      const max = family === "medium" ? 3 : 8;
      for (const [i, x] of games.slice(0, max).entries()) {
        if (i) w.addSpacer(family === "medium" ? 7 : 11);
        await line(w, x);
      }
    }
    w.addSpacer();
  }

  // iPhone decide el momento exacto; esto es lo más pronto que puede volver a preguntar
  w.refreshAfterDate = new Date(Date.now() + 1000 * (feed && !old ? feed.next : 600));
  if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(w);
  else await w.presentLarge();
  Script.complete();
})
