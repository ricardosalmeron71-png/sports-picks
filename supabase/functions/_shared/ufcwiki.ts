// Lee rankings (libra por libra y por división), campeones actuales e historial de títulos de la UFC
// desde el wikitext de Wikipedia ("UFC rankings" y "List of UFC champions").
// Son funciones puras: reciben texto y devuelven datos, sin red ni base de datos.

export interface RankRow {
  list: string; // 'p4p-men' | 'p4p-women' | 'heavyweight' | 'womens-bantamweight' …
  list_name: string; // "Libra por libra" | "Heavyweight" …
  gender: "M" | "F";
  rank: number; // 0 = campeón
  is_champion: boolean;
  is_interim: boolean;
  fighter_name: string;
  wiki_title: string | null;
  country: string | null; // ISO-3 (flagicon)
  record: string | null;
  trend: "up" | "down" | "steady" | "new" | null;
  trend_delta: number | null;
  weight_class: string | null;
  note: string | null; // estado (p. ej. "Welterweight Champion")
}

export interface ReignRow {
  division: string; // "Heavyweight", "Women's Bantamweight" …
  division_slug: string;
  gender: "M" | "F";
  ordinal: number | null; // null = interino
  seq: number; // orden dentro de la división
  champion_name: string;
  wiki_title: string | null;
  country: string | null;
  defeated: string | null;
  is_interim: boolean;
  event: string | null;
  location: string | null;
  won_on: string | null; // YYYY-MM-DD
  reign_days: number | null;
  defenses: number;
  defense_list: { opponent: string; event: string | null; date: string | null; note?: string }[];
  is_current: boolean;
  notes: string | null;
}

export interface CurrentChampion {
  division: string;
  division_slug: string;
  gender: "M" | "F";
  champion_name: string;
  wiki_title: string | null;
  country: string | null;
  since: string | null; // YYYY-MM-DD
  defenses: number;
}

// ---------- utilidades de wikitext ----------

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Quita <ref>…</ref>, <ref/> y comentarios (pueden ocupar varias líneas). */
export function stripRefs(t: string): string {
  return t
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>/]*\/>/gi, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
}

/** Primer enlace [[Destino|Texto]] → {title, text}. */
function firstLink(s: string): { title: string; text: string } | null {
  const m = s.match(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/);
  if (!m) return null;
  const title = m[1].trim();
  return { title, text: (m[2] ?? title).trim() };
}

/** Texto plano: quita plantillas simples, enlaces y marcas. */
export function plain(s: string): string {
  let t = s;
  t = t.replace(/\{\{(?:small|nowrap|nobr)\|([\s\S]*?)\}\}/gi, "$1");
  for (let i = 0; i < 3; i++) t = t.replace(/\{\{[^{}]*\}\}/g, "");
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1");
  t = t.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/'''?/g, "");
  return t.replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
/** "Oct 16, 1998" / "October 16, 1998" → "1998-10-16" */
export function parseDate(s: string): string | null {
  const m = s.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),\s*(\d{4})/);
  if (!m) return null;
  const mo = MONTHS[m[1].slice(0, 4).toLowerCase()] ?? MONTHS[m[1].slice(0, 3).toLowerCase()];
  if (!mo) return null;
  return `${m[3]}-${String(mo).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
}

/** Separa el texto de una tabla en filas; cada fila es una lista de celdas {header, text}. */
function tableRows(table: string): { header: boolean; text: string; attrs: string }[][] {
  const rows: { header: boolean; text: string; attrs: string }[][] = [];
  for (const chunk of table.split(/\n\|-[^\n]*/)) {
    const cells: { header: boolean; text: string; attrs: string }[] = [];
    let cur: { header: boolean; text: string; attrs: string } | null = null;
    for (const line of chunk.split("\n")) {
      if (/^\{\|/.test(line) || /^\|\}/.test(line) || /^\|\+/.test(line)) continue;
      const start = line.match(/^([!|])(.*)$/);
      if (start) {
        const header = start[1] === "!";
        // Varias celdas en una línea: "! a !! b" o "| a || b"
        const parts = start[2].split(header ? /!!|\|\|/ : /\|\|/);
        for (const p of parts) {
          // "attrs| contenido" (los atributos no llevan [[ ni {{)
          const am = p.match(/^([^|[{]*=[^|[{]*)\|(?!\|)([\s\S]*)$/);
          cur = { header, attrs: am ? am[1] : "", text: am ? am[2] : p };
          cells.push(cur);
        }
      } else if (cur) {
        cur.text += "\n" + line;
      }
    }
    if (cells.length) rows.push(cells);
  }
  return rows;
}

function sections(text: string, level: 2 | 3): { title: string; body: string; start: number }[] {
  const re = level === 2 ? /^==([^=].*?)==\s*$/gm : /^===([^=].*?)===\s*$/gm;
  const out: { title: string; body: string; start: number }[] = [];
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const start = m.index! + m[0].length;
    let end = i + 1 < marks.length ? marks[i + 1].index! : text.length;
    if (level === 3) {
      // Una sección === termina también en el siguiente == de nivel 2.
      const next2 = text.slice(start, end).search(/^==[^=]/m);
      if (next2 >= 0) end = start + next2;
    }
    out.push({ title: m[1].trim(), body: text.slice(start, end), start: m.index! });
  });
  return out;
}

function firstTable(body: string): string | null {
  const i = body.indexOf("{|");
  if (i < 0) return null;
  const j = body.indexOf("\n|}", i);
  return body.slice(i, j < 0 ? undefined : j + 3);
}

const flagOf = (s: string) => s.match(/\{\{flag(?:icon|athlete)?\|([A-Z]{3})/)?.[1] ?? null;

// ---------- rankings ----------

export function parseRankings(raw: string): { released: string | null; rows: RankRow[] } {
  const text = stripRefs(raw);
  const rows: RankRow[] = [];
  let released: string | null = null;

  for (const sec2 of sections(text, 2)) {
    const media = /media rankings/i.test(sec2.title);
    if (!media) continue;
    const gender: "M" | "F" = /women/i.test(sec2.title) ? "F" : "M";
    for (const sec of sections(sec2.body, 3)) {
      const isP4P = /pound-for-pound/i.test(sec.title);
      const name = sec.title.replace(/^Women's\s+/i, "").trim();
      const list = isP4P ? `p4p-${gender === "F" ? "women" : "men"}` : slugify((gender === "F" ? "womens-" : "") + name);
      const listName = isP4P ? "Libra por libra" : name;
      const rel = sec.body.match(/Rankings released on ([A-Za-z]+ \d{1,2}, \d{4})/);
      if (rel && !released) released = parseDate(rel[1]);
      const table = firstTable(sec.body);
      if (!table) continue;

      for (const cells of tableRows(table)) {
        const head = cells[0];
        if (!head?.header) continue;
        const h = head.text.trim();
        const champ = /Tooltip\|C\b|Champion/i.test(h) || /gold/i.test(head.attrs);
        const interim = /Tooltip\|IC\b|Interim/i.test(h);
        const num = h.match(/^\s*(\d+)\b/);
        if (!champ && !interim && !num) continue;
        const rest = cells.slice(1).map((c) => c.text);
        if (rest.length < 3) continue;
        const country = rest.map(flagOf).find(Boolean) ?? null;
        const fIdx = rest.findIndex((c) => /\[\[/.test(c) && !/flagicon/.test(c));
        if (fIdx < 0) continue;
        const link = firstLink(rest[fIdx]);
        if (!link) continue;
        const record = rest.map((c) => plain(c)).find((c) => /^\d+[–-]\d+(?:[–-]\d+)?/.test(c)) ?? null;
        const trendCell = rest.find((c) => /\{\{(steady|increase|decrease|new)/i.test(c)) ?? "";
        const tm = trendCell.match(/\{\{(steady|increase|decrease|new)[^}]*\}\}\s*(\d+)?/i);
        const trend = tm
          ? ({ steady: "steady", increase: "up", decrease: "down", new: "new" } as const)[tm[1].toLowerCase() as "steady"]
          : null;
        const wc = isP4P ? rest.slice(fIdx + 1).find((c) => /\(MMA\)/.test(c)) : null;
        const status = isP4P ? rest.slice(fIdx + 1).find((c) => /Champion/i.test(c)) : null;
        rows.push({
          list,
          list_name: listName,
          gender,
          rank: num ? Number(num[1]) : 0,
          is_champion: champ && !interim,
          is_interim: interim,
          fighter_name: link.text,
          wiki_title: link.title,
          country,
          record: record ? record.replace(/\s*\(.*$/, "").trim() : null,
          trend,
          trend_delta: tm?.[2] ? Number(tm[2]) : null,
          weight_class: wc ? plain(wc) : isP4P ? null : name,
          note: status ? plain(status) : null,
        });
      }
    }
  }
  return { released, rows };
}

// ---------- campeones e historial ----------

function divisionName(title: string): string {
  return title.replace(/\s*Championship\s*$/i, "").trim();
}

export function parseChampions(raw: string): { current: CurrentChampion[]; reigns: ReignRow[] } {
  const text = stripRefs(raw);
  const current: CurrentChampion[] = [];
  const reigns: ReignRow[] = [];

  for (const sec2 of sections(text, 2)) {
    // Campeones actuales
    if (/^Current champions$/i.test(sec2.title)) {
      for (const sec of sections(sec2.body, 3)) {
        const gender: "M" | "F" = /women/i.test(sec.title) ? "F" : "M";
        const table = firstTable(sec.body);
        if (!table) continue;
        for (const cells of tableRows(table)) {
          if (cells.length < 4 || !cells[0].header) continue;
          const dl = firstLink(cells[0].text);
          const div = dl ? dl.text : plain(cells[0].text);
          if (!div || /Division/i.test(div)) continue;
          const fullDiv = gender === "F" && !/^women/i.test(div) ? `Women's ${div}` : div;
          const link = firstLink(cells[1].text);
          if (!link) continue; // vacante
          current.push({
            division: fullDiv,
            division_slug: slugify(fullDiv),
            gender,
            champion_name: link.text,
            wiki_title: link.title,
            country: flagOf(cells[1].text),
            since: parseDate(plain(cells[2].text)),
            defenses: Number(plain(cells[3].text).match(/\d+/)?.[0] ?? 0),
          });
        }
      }
      continue;
    }

    // Historial por división
    const hist = sec2.title.match(/^(Men's|Women's) championship history$/i);
    const defunct = /^Defunct titles$/i.test(sec2.title);
    if (!hist && !defunct) continue;
    for (const sec of sections(sec2.body, 3)) {
      const division = divisionName(sec.title);
      const gender: "M" | "F" = /women/i.test(division) ? "F" : "M";
      const table = firstTable(sec.body);
      if (!table) continue;
      let seq = 0;
      let last: ReignRow | null = null;
      for (const cells of tableRows(table)) {
        const head = cells[0];
        if (!head?.header) continue;
        // Fila de nota (título despojado/vacante): ocupa toda la tabla.
        if (/colspan/i.test(head.attrs) || cells.length === 1) {
          const note = plain(head.text).replace(/^''|''$/g, "");
          if (last && note) last.notes = last.notes ? `${last.notes} ${note}` : note;
          continue;
        }
        if (cells.length < 5) continue;
        const h = plain(head.text);
        const ord = h.match(/^\d+$/) ? Number(h) : null;
        if (ord === null && !/^[—–-]$/.test(h)) continue;
        const nameCell = cells[1].text;
        const link = firstLink(nameCell);
        if (!link) continue;
        const defM = nameCell.match(/def\.\s*(?:interim champion\s*)?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/i);
        const interim = ord === null || /interim title/i.test(nameCell);
        const evLink = firstLink(cells[2].text);
        const loc = cells[2].text.match(/\{\{small\|([^}]*)\}\}/)?.[1] ?? null;
        const reignText = cells[4].text;
        const incumbent = /incumbent|age in days/i.test(reignText);
        const days = reignText.match(/([\d,]+)\s*days/);
        const defText = cells.slice(5).map((c) => c.text).join("\n");
        const defense_list: ReignRow["defense_list"] = [];
        for (const m of defText.matchAll(/\d+\.\s*def\.\s*(interim champion\s*)?\[\[([^\]|]+)(?:\|([^\]]+))?\]\](?:\s*at\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\])?(?:\s*on\s*([A-Za-z]+\.? \d{1,2}, \d{4}))?/gi)) {
          defense_list.push({
            opponent: (m[3] ?? m[2]).trim(),
            event: m[4] ? (m[5] ?? m[4]).trim() : null,
            date: m[6] ? parseDate(m[6]) : null,
            ...(m[1] ? { note: "vs. campeón interino" } : {}),
          });
        }
        const won_on = parseDate(plain(cells[3].text));
        let reign_days = days ? Number(days[1].replace(/,/g, "")) : null;
        if (incumbent && won_on) reign_days = Math.floor((Date.now() - Date.parse(won_on)) / 86_400_000);
        seq++;
        last = {
          division,
          division_slug: slugify(division),
          gender,
          ordinal: ord,
          seq,
          champion_name: link.text,
          wiki_title: link.title,
          country: flagOf(nameCell),
          defeated: defM ? (defM[2] ?? defM[1]).trim() : null,
          is_interim: interim,
          event: evLink?.text ?? null,
          location: loc ? plain(loc) : null,
          won_on,
          reign_days,
          defenses: defense_list.length,
          defense_list,
          is_current: incumbent,
          notes: null,
        };
        reigns.push(last);
      }
    }
  }
  // Marca como vigente el último reinado del campeón actual de cada división.
  for (const c of current) {
    const r = [...reigns].reverse().find((x) => x.division_slug === c.division_slug && x.champion_name === c.champion_name);
    if (r) r.is_current = true;
  }
  return { current, reigns };
}
