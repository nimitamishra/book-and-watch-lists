import { h, Store, connectHint, cover, dialog, pageHeader, toast } from "./ui.js";
import { normalize, onLists, safeUrl, splitTags, tagCounts } from "./model.js";
import { actorWorks, searchActors, searchCharacters } from "./lookup.js";

const store = new Store("favorites");
const lists = [new Store("books"), new Store("watch")];
const stores = [store, ...lists];
const titles = () => lists.flatMap((s) => s.items);

let type = "all";
let tag = "";
let find = "";

function openFavorite(existing) {
  const item = existing || normalize({ type: type === "actor" ? "actor" : "character", name: "" }, "favorites");
  let works = item.works;
  const input = (name, props = {}) => h("input", { name, value: item[name], ...props });
  const field = (label, control, cls) => h("label", { class: cls }, label, control);
  const kindSelect = h("select", { name: "type", onchange: () => setType() },
    h("option", { value: "character", selected: item.type === "character" }, "Character"),
    h("option", { value: "actor", selected: item.type === "actor" }, "Actor"));
  const from = field("From", input("from", { list: "titles", placeholder: "Book or show" }));
  const playedBy = field("Played by", input("playedBy", { placeholder: "If they've been on screen" }));
  const tags = h("input", { name: "tags", value: item.tags.join(", "), placeholder: "clever, loyal, slow burn", autocapitalize: "none" });
  const known = tagCounts(store.items).slice(0, 12);
  const status = h("p", { class: "form-status", role: "status" });

  const form = h("form", { class: "editor", novalidate: true, oninput: () => { form.dataset.dirty = "1"; }, onsubmit: (e) => {
    e.preventDefault();
    const f = form.elements;
    if (!f.name.value.trim()) {
      status.textContent = "Add a name first.";
      return f.name.focus();
    }
    if (f.image.value.trim() && !safeUrl(f.image.value)) return void (status.textContent = "The photo needs to be a web link.");
    const base = store.items.find((i) => i.id === item.id) || item;
    const actor = kindSelect.value === "actor";
    store.put({ ...base, type: kindSelect.value, name: f.name.value, image: f.image.value, why: f.why.value, tags: splitTags(tags.value),
      from: actor ? "" : f.from.value, playedBy: actor ? "" : f.playedBy.value, works: actor ? works : [] });
    d.close();
  } },
    field("Name", h("input", { name: "name", value: existing ? item.name : "" }), "wide"),
    from, playedBy,
    field("Why you like them", h("textarea", { name: "why", rows: "5", value: item.why }), "wide"),
    h("div", { class: "wide stack tight" },
      field("Traits, separated by commas", tags),
      known.length > 0 && h("div", { class: "tags" }, known.map(([t]) => h("button", { type: "button", onclick: () => {
        const now = splitTags(tags.value);
        tags.value = (now.includes(t) ? now.filter((x) => x !== t) : [...now, t]).join(", ");
        form.dataset.dirty = "1";
      } }, t)))),
    field("Photo link", input("image", { inputmode: "url", autocapitalize: "none" }), "wide"),
    h("datalist", { id: "titles" }, [...new Set(titles().map((t) => t.title))].sort().map((t) => h("option", { value: t }))),
    status,
    h("div", { class: "row wide actions" },
      h("button", { class: "primary" }, existing ? "Save" : "Add favorite"),
      existing && h("button", { type: "button", class: "quiet danger", onclick: () => {
        const copy = store.items.find((i) => i.id === item.id) || item;
        store.remove(copy);
        d.close();
        toast(`Removed ${item.name}.`, { label: "Undo", run: () => store.put(copy) });
      } }, "Remove")));

  const results = h("div", { class: "results pick", "aria-live": "polite" });
  const query = h("input", { type: "search", autocomplete: "off" });
  const hint = h("span");
  let timer, latest = 0;
  const say = (message) => results.replaceChildren(h("p", { class: "muted" }, message));

  function setType() {
    const actor = kindSelect.value === "actor";
    from.hidden = playedBy.hidden = actor;
    hint.textContent = actor ? "Search for an actor" : "Search a show to pick from its cast";
    query.placeholder = actor ? "Actor's name" : "Show title";
    latest++;
    clearTimeout(timer);
    results.replaceChildren();
    query.value = "";
  }

  async function pick(hit) {
    const f = form.elements;
    f.name.value = hit.name;
    f.image.value = hit.image;
    f.from.value = hit.from || "";
    f.playedBy.value = hit.playedBy || "";
    works = [];
    form.dataset.dirty = "1";
    results.replaceChildren();
    query.value = "";
    f.why.focus();
    if (hit.tvmaze) {
      try {
        const found = await actorWorks(hit.tvmaze);
        if (f.name.value !== hit.name) return;
        works = found;
        // Saved before the credits arrived: add them to the saved copy.
        const saved = store.items.find((i) => i.id === item.id);
        if (!d.isConnected && saved?.name === hit.name) store.put({ ...saved, works });
      } catch { /* only used to match the watchlist */ }
    }
  }

  query.addEventListener("input", () => {
    clearTimeout(timer);
    const q = query.value.trim();
    const run = ++latest;
    if (q.length < 3) return results.replaceChildren();
    timer = setTimeout(async () => {
      say("Searching");
      try {
        const hits = await (kindSelect.value === "actor" ? searchActors : searchCharacters)(q);
        if (run !== latest) return;
        if (!hits.length) return say("No matches. Fill in the details below.");
        results.replaceChildren(...hits.map((hit) => h("button", { type: "button", class: "result", onclick: () => pick(hit) },
          cover({ title: hit.name, cover: hit.image }, "small"),
          h("span", {}, h("strong", {}, hit.name), h("span", { class: "muted" }, hit.detail)))));
      } catch {
        if (run === latest) say("Search isn't responding. Fill in the details below.");
      }
    }, 500);
  });

  const d = dialog(existing ? "Edit favorite" : "Add a favorite",
    h("div", { class: existing ? "stack" : "finder stack" }, field("Who", kindSelect), !existing && h("label", {}, hint, query), !existing && results), form);
  setType();
  (existing ? form.elements.why : query).focus();
}

function row(f, all) {
  const seen = onLists(f, all).map((i) => i.title);
  const facts = f.type === "actor"
    ? (seen.length ? `On your list: ${seen.join(", ")}` : "Actor")
    : [f.from && `from ${f.from}`, f.playedBy && `played by ${f.playedBy}`].filter(Boolean).join(", ") || "Character";
  return h("li", { class: "favorite" },
    h("button", { type: "button", class: "cover-button", "aria-label": `Edit ${f.name}`, onclick: () => openFavorite(f) }, cover({ title: f.name, cover: f.image })),
    h("div", { class: "favorite-body" },
      h("h3", {}, h("button", { type: "button", class: "title-button", onclick: () => openFavorite(f) }, f.name)),
      h("p", { class: "muted" }, facts),
      f.why ? h("p", { class: "why" }, f.why) : h("button", { type: "button", class: "quiet", onclick: () => openFavorite(f) }, "Say why you like them"),
      f.tags.length > 0 && tagRow(f.tags.map((t) => [t]))));
}

const tagRow = (tags) => h("div", { class: "tags" }, tags.map(([t, n]) =>
  h("button", { type: "button", "aria-pressed": String(tag === t), onclick: () => { tag = tag === t ? "" : t; render(); } }, n ? `${t} ${n}` : t)));

const searchBox = h("input", { type: "search", placeholder: "Search favorites", "aria-label": "Search favorites", oninput: () => { find = searchBox.value; render(); } });
const tabs = h("div", { class: "tabs", role: "group", "aria-label": "Show" });
const likes = h("div", { class: "likes" });
const list = h("div");
const head = h("div", { class: "list-head" }, tabs, searchBox);

function render() {
  const items = store.items;
  const all = titles();
  const count = (t) => (t === "all" ? items.length : items.filter((i) => i.type === t).length);
  if (!count(type)) type = "all";
  const shown = items.filter((i) => type === "all" || i.type === type);
  const traits = tagCounts(shown);
  if (!traits.some(([t]) => t === tag)) tag = "";
  head.hidden = !items.length;
  tabs.replaceChildren(...[["all", "All"], ["character", "Characters"], ["actor", "Actors"]].filter(([t]) => count(t)).map(([t, label]) =>
    h("button", { type: "button", "aria-pressed": String(type === t), onclick: () => { type = t; render(); } }, label, h("span", {}, count(t)))));
  likes.hidden = !traits.length;
  likes.replaceChildren(h("p", { class: "muted" }, "What you keep liking"), tagRow(traits.slice(0, 15)));
  const q = find.trim().toLowerCase();
  const rows = shown
    .filter((i) => !tag || i.tags.includes(tag))
    .filter((i) => !q || [i.name, i.from, i.playedBy, i.why, ...i.tags].join(" ").toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  list.replaceChildren(
    !items.length ? h("div", { class: "empty" }, h("p", {}, "No favorites yet. Add a character you still think about, or an actor you'd watch in anything."),
      h("button", { type: "button", class: "primary", onclick: () => openFavorite() }, "Add a favorite"), connectHint(stores))
      : rows.length ? h("ul", { class: "favorites" }, rows.map((f) => row(f, all)))
        : h("p", { class: "muted" }, "Nothing matches that."));
}

document.getElementById("app").append(
  pageHeader("favorites", "../", stores, h("button", { type: "button", class: "primary", onclick: () => openFavorite() }, "Add a favorite")),
  h("main", {}, h("h1", { class: "shell" }, "Favorites"), h("section", { class: "shell section first" }, head, likes, list)));
stores.forEach((s) => { s.addEventListener("change", render); });
render();
stores.forEach((s) => s.sync());
