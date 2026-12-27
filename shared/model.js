// Pure data logic: no DOM, no network, so it can be tested with `node --test`.

export const STATUSES = {
  books: {
    reading: "Reading",
    paused: "Left off",
    want: "Want to read",
    again: "Reread next",
    finished: "Read",
    dropped: "Dropped",
    unsorted: "Not sorted yet",
  },
  watch: {
    reading: "Watching",
    paused: "Left off",
    want: "Want to watch",
    again: "Rewatch next",
    finished: "Watched",
    dropped: "Dropped",
    unsorted: "Not sorted yet",
  },
};

export const WATCH_TYPES = ["K-drama", "Show", "Movie", "Anime", "Other"];

const text = (v, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "");

// Only http(s) links are ever rendered, so imported data can't smuggle in javascript: URLs.
export function safeUrl(value) {
  const raw = text(value, 2000);
  if (!raw) return "";
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^/:]+:\d+/.test(raw);
  try {
    const url = new URL(hasScheme ? raw : `https://${raw}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

export function normalize(raw, kind) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    id: text(r.id, 80) || crypto.randomUUID(),
    title: text(r.title, 300) || "Untitled",
    creator: text(r.creator, 300),
    year: num(r.year),
    type: kind === "watch" ? (WATCH_TYPES.includes(r.type) ? r.type : "Show") : "",
    cover: safeUrl(r.cover),
    status: r.status in STATUSES[kind] ? r.status : "want",
    at: num(r.at) ?? 0, // page (books) or episode (watch)
    total: num(r.total), // pages or episodes
    season: num(r.season),
    spot: text(r.spot, 200), // free text, e.g. "chapter 12" or "41:20"
    series: text(r.series, 200),
    seriesNo: num(r.seriesNo),
    seriesNote: text(r.seriesNote, 100),
    releaseDate: date(r.releaseDate),
    rating: Math.min(5, num(r.rating) ?? 0),
    notes: text(r.notes, 20000),
    links: (Array.isArray(r.links) ? r.links : [])
      .map((l) => ({ label: text(l?.label, 80), url: safeUrl(l?.url) }))
      .filter((l) => l.url)
      .slice(0, 20),
    startedAt: date(r.startedAt),
    finishedAt: date(r.finishedAt),
    times: num(r.times) ?? 0, // how many times finished
    updatedAt: num(r.updatedAt) ?? 0,
    deleted: r.deleted === true,
  };
}

export function parseFile(raw, kind) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  const items = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(items)) throw new Error("That file isn't a list this app can read.");
  return items.map((i) => normalize(i, kind));
}

// Per-item, newest edit wins. Deletions are kept as tombstones so another
// device can't bring a deleted item back.
export function merge(a, b) {
  const map = new Map();
  for (const item of [...a, ...b]) {
    const seen = map.get(item.id);
    if (!seen || item.updatedAt > seen.updatedAt) map.set(item.id, item);
  }
  return [...map.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

export const serialize = (items) =>
  JSON.stringify({ version: 1, items: merge(items, []) }, null, 2) + "\n";

export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daysUntil(iso, today = localDate()) {
  return Math.round((Date.parse(iso) - Date.parse(today)) / 86400000);
}

export const isUpcoming = (item, today = localDate()) =>
  Boolean(item.releaseDate) && item.releaseDate > today;

export const progress = (item) =>
  item.total ? Math.min(1, item.at / item.total) : null;

// Applying a status also keeps dates, progress and the finished count honest.
export function withStatus(item, status, today = localDate()) {
  if (item.status === status) return item;
  const next = { ...item, status };
  const starting = status === "reading" || status === "paused";
  if (starting && ["finished", "again"].includes(item.status)) {
    next.at = 0;
    next.spot = "";
    next.season = null;
    next.startedAt = today;
    next.finishedAt = "";
  } else if (starting && !item.startedAt) {
    next.startedAt = today;
  }
  if (status === "finished") {
    if (item.status !== "again") {
      next.times = item.times + 1;
      if (starting || ["reading", "paused"].includes(item.status)) next.finishedAt = today;
    }
    if (item.total) next.at = item.total;
    next.spot = "";
  }
  return next;
}

export function withProgress(item, at, total = item.total) {
  const next = { ...item, at: num(at) ?? 0, total: num(total) || null };
  if (next.total && next.at > next.total) next.at = next.total;
  return next;
}

export function bySeries(items) {
  const groups = new Map();
  for (const item of items) {
    if (!item.series) continue;
    const key = item.series.toLowerCase();
    if (!groups.has(key)) groups.set(key, { name: item.series, items: [] });
    groups.get(key).items.push(item);
  }
  for (const g of groups.values())
    g.items.sort((a, b) => (a.seriesNo ?? 999) - (b.seriesNo ?? 999) || a.title.localeCompare(b.title));
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}
