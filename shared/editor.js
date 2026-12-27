import { h, dialog, toast, cover } from "./ui.js";
import { OWNING, STATUSES, TOPICS, WATCH_TYPES, normalize, safeUrl, splitTags, tagCounts, withStatus } from "./model.js";
import { episodeCount, search } from "./lookup.js";

export function openEditor(store, existing) {
  const kind = store.kind;
  const books = kind === "books";
  const podcast = kind === "podcasts";
  const watch = kind === "watch";
  const item = existing || normalize({ status: "want", type: "K-drama" }, kind);
  const val = (v) => (v === null || v === 0 ? "" : String(v));
  const input = (name, props = {}) => h("input", { name, value: val(item[name]), ...props });
  const field = (label, control, cls) => h("label", { class: cls }, label, control);
  const number = { type: "number", min: "0", inputmode: "numeric" };
  const option = (value, label, selected) => h("option", { value, selected: value === selected }, label);

  const linkRows = h("div", { class: "stack tight" });
  const addLink = (l = { label: "", url: "" }) => {
    const row = h("div", { class: "link-row" },
      h("input", { "data-link": "label", value: l.label, placeholder: books ? "PDF" : podcast ? "Spotify" : "Watch here", "aria-label": "Link name" }),
      h("input", { "data-link": "url", value: l.url, placeholder: "https://", inputmode: "url", autocapitalize: "none", "aria-label": "Link address" }),
      h("button", { type: "button", class: "quiet", "aria-label": "Remove link", onclick: () => row.remove() }, "Remove"));
    linkRows.append(row);
  };
  item.links.forEach(addLink);
  if (!item.links.length) addLink();

  const topics = h("input", { name: "topics", value: item.topics.join(", "), autocapitalize: "none" });
  const topicChoices = [...new Set([...tagCounts(store.items, "topics").map(([t]) => t), ...TOPICS])].slice(0, 12);

  const status = h("p", { class: "form-status", role: "status" });
  const seriesNames = [...new Set(store.items.map((i) => i.series).filter(Boolean))];

  const form = h("form", { class: "editor", novalidate: true, oninput: () => { form.dataset.dirty = "1"; }, onsubmit: (e) => {
    e.preventDefault();
    const f = form.elements;
    if (!f.title.value.trim()) {
      status.textContent = "Add a title first.";
      return f.title.focus();
    }
    const links = [...linkRows.children].map((r) => ({
      label: r.querySelector("[data-link=label]").value,
      url: r.querySelector("[data-link=url]").value.trim(),
    })).filter((l) => l.url);
    const bad = links.find((l) => !safeUrl(l.url));
    if (bad) return void (status.textContent = `“${bad.url}” isn't a web link. A file on your computer needs to be uploaded somewhere, like Google Drive, first.`);
    // Take the newest copy so a sync that landed while this was open isn't lost.
    const base = store.items.find((i) => i.id === item.id) || item;
    const get = (n) => f[n]?.value ?? base[n];
    const edited = { ...base, links, topics: splitTags(topics.value) };
    for (const n of ["title", "creator", "year", "type", "cover", "at", "total", "season", "spot", "series", "seriesNo", "own", "releaseDate", "rating", "notes", "startedAt", "finishedAt"]) edited[n] = get(n);
    const clean = normalize(edited, kind);
    let next = withStatus(clean, f.status.value);
    // Starting a reread clears the old place, but not one that was just typed in.
    if (next.status !== "finished") {
      for (const n of ["at", "spot", "season"]) if (clean[n] && clean[n] !== base[n]) next = { ...next, [n]: clean[n] };
    }
    store.put(next);
    d.close();
  } },
    field("Title", input("title", { required: true, value: existing ? item.title : "" }), "wide"),
    field(books ? "Author" : podcast ? "Host" : "Network or director", input("creator")),
    !podcast && field("Year", input("year", number)),
    watch && field("Type", h("select", { name: "type" }, WATCH_TYPES.map((t) => option(t, t, item.type)))),
    field("Status", h("select", { name: "status" }, Object.entries(STATUSES[kind]).map(([k, v]) => option(k, v, item.status)))),
    field("Rating", h("select", { name: "rating" }, ["No rating", "1 of 5", "2 of 5", "3 of 5", "4 of 5", "5 of 5"].map((t, i) => option(String(i), t, String(Math.round(item.rating)))))),
    books && field("Your copy", h("select", { name: "own" }, option("", "Don't own it", item.own), Object.entries(OWNING).map(([k, v]) => option(k, v, item.own))), "wide"),
    h("fieldset", { class: "wide" }, h("legend", {}, "Where you left off"),
      watch && field("Season", input("season", number)),
      field(books ? "Page" : "Episode", input("at", number)),
      !podcast && field(books ? "Pages in your copy" : "Episodes in total", input("total", number)),
      field("Exact spot", input("spot", { placeholder: books ? "chapter 12" : podcast ? "episode title or 41:20" : "41:20" }))),
    h("fieldset", { class: "wide links" }, h("legend", {}, "Links"), linkRows,
      h("button", { type: "button", class: "quiet", onclick: () => addLink() }, "Add another link")),
    h("div", { class: "wide stack tight" }, field("Topics, separated by commas", topics),
      h("div", { class: "tags" }, topicChoices.map((t) => h("button", { type: "button", onclick: () => {
        const now = splitTags(topics.value);
        topics.value = (now.includes(t) ? now.filter((x) => x !== t) : [...now, t]).join(", ");
        form.dataset.dirty = "1";
      } }, t)))),
    field(podcast ? "What stuck with you" : "What happened, so you remember later", h("textarea", { name: "notes", rows: "5", value: item.notes }), "wide"),
    h("details", { class: "wide", open: Boolean(item.series) },
      h("summary", {}, "Series, dates and cover"),
      h("div", { class: "editor inner" },
        field("Series", input("series", { list: "series-names" })),
        field("Number in series", input("seriesNo", { type: "number", min: "0", step: "0.5" })),
        field("Comes out on", input("releaseDate", { type: "date" })),
        field("Started", input("startedAt", { type: "date" })),
        field("Finished", input("finishedAt", { type: "date" })),
        field("Cover image link", input("cover", { inputmode: "url" })),
        h("datalist", { id: "series-names" }, seriesNames.map((n) => h("option", { value: n }))))),
    status,
    h("div", { class: "row wide actions" },
      h("button", { class: "primary" }, existing ? "Save" : books ? "Add book" : podcast ? "Add podcast" : "Add to watchlist"),
      existing && !podcast && h("a", { class: "link", target: "_blank", rel: "noopener noreferrer",
        href: `https://www.google.com/search?${new URLSearchParams({ q: `${item.title} ${books ? item.creator : item.type} recap full plot spoilers` })}` }, "Find a recap"),
      existing && h("button", { type: "button", class: "quiet danger", onclick: () => {
        const copy = store.items.find((i) => i.id === item.id) || item;
        store.remove(copy);
        d.close();
        toast(`Removed ${item.title}.`, { label: "Undo", run: () => store.put(copy) });
      } }, "Remove")));

  const fill = async (hit) => {
    const f = form.elements;
    for (const k of ["title", "creator", "year", "type", "cover", "total"]) if (f[k]) f[k].value = hit[k] ?? "";
    form.dataset.dirty = "1";
    if (hit.links?.length) {
      linkRows.replaceChildren();
      hit.links.forEach(addLink);
    }
    results.replaceChildren();
    query.value = "";
    f.status.focus();
    if (hit.tvmaze) {
      try {
        const n = await episodeCount(hit.tvmaze);
        if (n && !f.total.value && f.title.value === hit.title) f.total.value = n;
      } catch { /* the count is a convenience; it can be typed in */ }
    }
  };

  const results = h("div", { class: "results", "aria-live": "polite" });
  const query = h("input", { type: "search", placeholder: books ? "Title or author" : podcast ? "Podcast name" : "Show or film title", autocomplete: "off" });
  let timer, latest = 0;
  query.addEventListener("input", () => {
    clearTimeout(timer);
    const q = query.value.trim();
    const run = ++latest;
    if (q.length < 3) return results.replaceChildren();
    timer = setTimeout(async () => {
      results.replaceChildren(h("p", { class: "muted" }, "Searching"));
      try {
        const hits = await search(kind, q);
        if (run !== latest) return;
        results.replaceChildren(...(hits.length
          ? hits.map((hit) => h("button", { type: "button", class: "result", onclick: () => fill(hit) },
              cover(hit, "small"), h("span", {}, h("strong", {}, hit.title), h("span", { class: "muted" }, [hit.type, hit.creator, hit.year].filter(Boolean).join(" · ")))))
          : [h("p", { class: "muted" }, "No matches. Fill in the details below.")]));
      } catch {
        if (run === latest) results.replaceChildren(h("p", { class: "muted" }, "Search isn't responding. Fill in the details below."));
      }
    }, 400);
  });

  const d = dialog(existing ? "Edit" : books ? "Add a book" : podcast ? "Add a podcast" : "Add something to watch",
    !existing && h("div", { class: "finder" }, h("label", {}, "Search to fill this in", query), results), form);
  if (!existing) query.focus();
}
