/*
 * data.js — load, parse and index the vocabulary dataset.
 *
 * Loading strategy:
 *   1) fetch data/vocabulary.csv  (works on GitHub Pages / any web server)
 *   2) fall back to window.VOCAB_DATA from data/vocab-data.js (works from disk)
 *
 * All values from the CSV are treated as untrusted text and are escaped by the
 * UI layer before being inserted into the DOM.
 */
const Data = (() => {
  let cards = [];

  function normalize(row, i) {
    const unitRaw = row.unit;
    return {
      id: String(row.id || row.word || "card-" + i).trim(),
      word: String(row.word || "").trim(),
      pos: String(row.pos || "").trim(),
      ipa: String(row.ipa || "").trim(),
      definition: String(row.definition || "").trim(),
      example: String(row.example || "").trim(),
      unit: unitRaw === "" || unitRaw == null ? null : Number(unitRaw),
      topic: String(row.topic || "General").trim(),
      category: String(row.category || "General").trim(),
    };
  }

  function setCards(rows) {
    const seen = new Set();
    const out = [];
    rows.forEach((r, i) => {
      const c = normalize(r, i);
      if (!c.word || !c.definition) return; // skip incomplete entries
      let id = c.id;
      while (seen.has(id)) id = id + "-" + i; // guarantee uniqueness
      c.id = id;
      seen.add(id);
      out.push(c);
    });
    cards = out;
    return cards;
  }

  /* RFC-4180-ish CSV parser: handles quoted fields, embedded commas/newlines
     and doubled quotes. */
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, ""); // strip BOM
    const rows = [];
    let field = "";
    let row = [];
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field); field = "";
      } else if (ch === "\n") {
        row.push(field); rows.push(row); row = []; field = "";
      } else if (ch !== "\r") {
        field += ch;
      }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return [];
    const header = rows.shift().map((h) => h.trim());
    return rows
      .filter((r) => r.some((v) => v !== ""))
      .map((r) => {
        const obj = {};
        header.forEach((h, idx) => (obj[h] = r[idx] !== undefined ? r[idx] : ""));
        return obj;
      });
  }

  async function load() {
    try {
      const res = await fetch("data/vocabulary.csv", { cache: "no-store" });
      if (res.ok) {
        const rows = parseCSV(await res.text());
        if (rows.length) return setCards(rows);
      }
    } catch (_) {
      /* fetch blocked (opened via file://) — use embedded fallback */
    }
    if (Array.isArray(window.VOCAB_DATA) && window.VOCAB_DATA.length) {
      return setCards(window.VOCAB_DATA);
    }
    return setCards([]);
  }

  function loadFromCSVText(text) {
    return setCards(parseCSV(text));
  }

  function toCSV() {
    const cols = ["id", "word", "pos", "ipa", "definition", "example", "unit", "topic", "category"];
    const esc = (v) => {
      const s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [cols.join(",")];
    for (const c of cards) lines.push(cols.map((k) => esc(c[k])).join(","));
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  const all = () => cards;
  const count = () => cards.length;
  const byId = (id) => cards.find((c) => c.id === id) || null;

  function topics() {
    const map = new Map();
    for (const c of cards) {
      if (!map.has(c.topic)) {
        map.set(c.topic, { topic: c.topic, category: c.category, unit: c.unit, cards: [] });
      }
      map.get(c.topic).cards.push(c);
    }
    return [...map.values()];
  }

  function categories() {
    const set = new Set(cards.map((c) => c.category));
    return [...set];
  }

  return { load, loadFromCSVText, setCards, parseCSV, toCSV, all, count, byId, topics, categories };
})();
