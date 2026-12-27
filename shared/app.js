import { h, Store, connectHint, cover, pageHeader, shortDate, toast } from "./ui.js";
import { OWNING, STATUSES, TOPICS, bySeries, daysUntil, isUpcoming, localDate, tagCounts, titleKey, withStatus } from "./model.js";
import { inProgress, linkButtons, pickupRow, whereAt } from "./pickup.js";
import { openEditor } from "./editor.js";
import { IDEAS } from "./ideas.js";
import { SERIES, toItems } from "../books/series.js";

const kind = document.body.dataset.kind;
const books = kind === "books";
const podcasts = kind === "podcasts";
const names = STATUSES[kind];
const store = new Store(kind);
const open = (item) => openEditor(store, item);

let filter = "all";
let find = "";
let topic = "";
let own = "";

// Titles brought in from old notes, waiting for one tap to say where they belong.
function sortButtons(item) {
  if (item.status !== "unsorted") return null;
  const choices = books
    ? [["finished", "Read it"], ["want", "Want to"], ["reading", "Reading"], ["dropped", "Drop"]]
    : [["finished", names.finished], ["want", "Want to"], ["reading", names.reading], ["dropped", "Drop"]];
  return choices.map(([status, label]) => h("button", { type: "button", "aria-label": `${label}: ${item.title}`, onclick: () => {
    store.put(withStatus(item, status));
    toast(`${item.title}: ${names[status]}.`, { label: "Undo", run: () => store.put(item) });
  } }, label));
}

const releaseText = (item) => {
  const days = daysUntil(item.releaseDate);
  return `${shortDate(item.releaseDate)}, ${days === 1 ? "tomorrow" : `in ${days} days`}`;
};
const statusText = (item) => {
  if (isUpcoming(item)) return `Out ${releaseText(item)}`;
  const count = item.status === "finished" && item.times > 1 ? ` ${item.times} times` : "";
  return names[item.status] + count;
};

function seriesBlock(group) {
  const out = group.items.filter((i) => !isUpcoming(i));
  const upcoming = group.items.find((i) => isUpcoming(i));
  const setAll = h("select", { "aria-label": `Set every item in ${group.name}`, onchange: (e) => {
    const before = out;
    store.put(...out.map((i) => withStatus(i, e.target.value)));
    toast(`Set ${out.length} to ${names[e.target.value]}.`, { label: "Undo", run: () => store.put(...before) });
  } },
    h("option", { value: "", selected: true, disabled: true }, "Set all to"),
    ["want", "again", "finished"].map((s) => h("option", { value: s }, names[s])));
  return h("section", { class: "series" },
    h("div", { class: "series-head" },
      h("div", {}, h("h3", {}, group.name),
        upcoming && h("p", { class: "next-out" }, h("strong", {}, upcoming.title), ` comes out ${releaseText(upcoming)}.`)),
      setAll),
    h("ol", { class: "strip" }, group.items.map((i) =>
      h("li", {}, h("button", { type: "button", "data-status": i.status, onclick: () => open(i) },
        cover(i, "medium"),
        h("span", { class: "strip-title" }, i.seriesNo !== null && h("b", {}, `${i.seriesNo}. `), i.title),
        h("span", { class: "muted" }, statusText(i)),
        i.seriesNote && h("span", { class: "muted" }, i.seriesNote))))));
}

function presets() {
  if (!books) return null;
  const have = new Set(store.items.map((i) => i.id));
  const missing = SERIES.filter((s) => !s.books.some((b) => have.has(b.id)));
  if (!missing.length) return null;
  return h("section", { class: "shell section" },
    h("h2", {}, "Add a series in order"),
    h("ul", { class: "presets" }, missing.map((s) => {
      const add = (status) => {
        store.put(...toItems(s, status, localDate()));
        toast(`Added ${s.name}.`);
      };
      return h("li", {},
        h("div", {}, h("h3", {}, s.name), h("p", { class: "muted" }, `${s.author}, ${s.books.length} books. ${s.about}`)),
        h("div", { class: "row" },
          h("button", { type: "button", onclick: () => add("finished") }, "I've read these"),
          h("button", { type: "button", onclick: () => add("again") }, "I want to reread"),
          h("button", { type: "button", onclick: () => add("want") }, "New to me")));
    })));
}

// Things worth trying, by topic. Each one leaves this section once it's on the list.
function ideas() {
  const have = new Set(store.items.flatMap((i) => [i.id, titleKey(i.title)]));
  const left = (IDEAS[kind] || []).filter((i) => !have.has(i.id) && !have.has(titleKey(i.title)));
  if (!left.length) return null;
  return h("section", { class: "shell section" }, h("h2", {}, podcasts ? "Podcasts to try" : "Books to try"),
    TOPICS.filter((t) => left.some((i) => i.topics.includes(t))).map((t) => h("section", { class: "series" },
      h("div", { class: "series-head" }, h("h3", {}, t[0].toUpperCase() + t.slice(1))),
      h("ul", { class: "strip" }, left.filter((i) => i.topics.includes(t)).map((i) => {
        const add = (status) => {
          store.put(withStatus({ ...i, status: "want", times: 0 }, status));
          toast(`${i.title}: ${names[status]}.`, { label: "Undo", run: () => store.remove(store.items.find((x) => x.id === i.id) || i) });
        };
        return h("li", {}, h("div", { class: "idea" }, cover(i), h("strong", {}, i.title), h("span", { class: "muted" }, i.creator),
          h("div", { class: "row" },
            h("button", { type: "button", "aria-label": `Want to: ${i.title}`, onclick: () => add("want") }, "Want to"),
            h("button", { type: "button", class: "quiet", "aria-label": `${names.finished}: ${i.title}`, onclick: () => add("finished") }, names.finished))));
      })))));
}

function listRows() {
  const q = find.trim().toLowerCase();
  const rank = Object.keys(names);
  const rows = store.items
    .filter((i) => filter === "all" || i.status === filter)
    .filter((i) => !own || i.own === own)
    .filter((i) => !topic || i.topics.includes(topic))
    .filter((i) => !q || `${i.title} ${i.creator} ${i.series} ${i.type} ${i.topics.join(" ")} ${i.notes}`.toLowerCase().includes(q))
    .sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status) ||
      a.series.localeCompare(b.series) || (a.seriesNo ?? 0) - (b.seriesNo ?? 0) || b.updatedAt - a.updatedAt);
  if (!rows.length) return h("p", { class: "muted" }, q ? "Nothing matches that search." : "Nothing here yet.");
  if (filter !== "unsorted") return h("ul", { class: "wall" }, rows.map((i) => h("li", {},
    h("button", { type: "button", onclick: () => open(i) },
      cover(i),
      h("strong", {}, i.title),
      h("span", { class: "muted" }, ["reading", "paused"].includes(i.status) && whereAt(i, kind) || statusText(i)),
      i.own === "own" && h("span", { class: "owned" }, "Own it"),
      i.rating > 0 && h("span", { class: "rating" }, `${Math.round(i.rating)}/5`)))));
  return h("ul", { class: "rows" }, rows.map((i) => h("li", {},
    h("button", { type: "button", class: "row-main", onclick: () => open(i) },
      cover(i, "small"),
      h("span", {}, h("strong", {}, i.title),
        h("span", { class: "muted" }, [!books && i.type, i.creator, i.series && i.series !== i.title && i.series].filter(Boolean).join(" · ")))),
    h("span", { class: "row-meta" },
      h("span", { class: "status", "data-status": i.status }, statusText(i)),
      h("span", { class: "muted" }, [
        ["reading", "paused"].includes(i.status) && whereAt(i, kind),
        i.rating > 0 && `${Math.round(i.rating)} of 5`,
        i.notes && "has notes"].filter(Boolean).join(" · "))),
    h("span", { class: "row" }, sortButtons(i), linkButtons(i)))));
}

const searchBox = h("input", { type: "search", placeholder: "Search your list", "aria-label": "Search your list", oninput: () => { find = searchBox.value; list.replaceChildren(listRows()); } });
const tabs = h("div", { class: "tabs", role: "group", "aria-label": "Show" });
const topicTabs = h("div", { class: "tags topics", role: "group", "aria-label": "Topics" });
const ownTabs = h("div", { class: "tags owning", role: "group", "aria-label": "Your copies" });
const list = h("div");
const upper = h("div");
const lower = h("div");
const everything = h("section", { class: "shell section" }, h("div", { class: "list-head" }, h("h2", {}, "Everything"), searchBox), tabs, ownTabs, topicTabs, list);

function render() {
  const items = store.items;
  const current = inProgress(items);
  const series = bySeries(items);
  upper.replaceChildren(
    ...(current.length ? [h("section", { class: "shell section first" },
      h("h2", {}, "Where you left off"),
      current.map((i, n) => pickupRow(i, kind, store, open, n === 0)))] : []),
    ...(!items.length ? [h("section", { class: "shell section first empty" },
      h("p", {}, books ? "Your shelf is empty. Add a book, or start with one of these series." : podcasts ? "Nothing here yet. Add a podcast you love, or try one of the ones below." : "Nothing here yet. Add the show you're in the middle of and the episode you stopped at."),
      !books && h("button", { type: "button", class: "primary", onclick: () => open() }, podcasts ? "Add a podcast" : "Add something to watch"), connectHint([store]))] : []),
    ...(series.length ? [h("section", { class: "shell section" }, h("h2", {}, "Series, in order"), series.map(seriesBlock))] : []));
  const unsorted = items.filter((i) => i.status === "unsorted").length;
  if (unsorted) {
    upper.append(h("section", { class: "shell section sorting" },
      h("p", {}, h("strong", {}, String(unsorted)), ` ${unsorted === 1 ? "title isn't" : "titles aren't"} sorted yet.`),
      filter !== "unsorted" && h("button", { type: "button", onclick: () => { filter = "unsorted"; render(); everything.scrollIntoView(); } }, "Sort them")));
  }
  everything.hidden = !items.length;
  const count = (s) => (s === "all" ? items.length : items.filter((i) => i.status === s).length);
  if (!count(filter)) filter = "all";
  tabs.replaceChildren(...["all", ...Object.keys(names)].filter(count).map((s) =>
    h("button", { type: "button", "aria-pressed": String(filter === s), onclick: () => { filter = s; render(); } }, s === "all" ? "All" : names[s], h("span", {}, count(s)))));
  const owning = Object.keys(OWNING).filter((k) => items.some((i) => i.own === k));
  if (!owning.includes(own)) own = "";
  ownTabs.hidden = !owning.length;
  ownTabs.replaceChildren(...owning.map((k) => h("button", { type: "button", "aria-pressed": String(own === k), onclick: () => { own = own === k ? "" : k; render(); } }, `${OWNING[k]} ${items.filter((i) => i.own === k).length}`)));
  const topics = tagCounts(items, "topics");
  if (!topics.some(([t]) => t === topic)) topic = "";
  topicTabs.hidden = !topics.length;
  topicTabs.replaceChildren(...topics.map(([t, n]) => h("button", { type: "button", "aria-pressed": String(topic === t), onclick: () => { topic = topic === t ? "" : t; render(); } }, `${t} ${n}`)));
  list.replaceChildren(listRows());
  lower.replaceChildren(...[presets(), ideas()].filter(Boolean));
}

document.getElementById("app").append(
  pageHeader(kind, "../", [store], h("button", { type: "button", class: "primary", onclick: () => open() }, books ? "Add a book" : podcasts ? "Add a podcast" : "Add")),
  h("main", {}, h("h1", { class: "shell" }, books ? "Booklist" : podcasts ? "Podcasts" : "Watchlist"), upper, everything, lower));

// A background sync shouldn't wipe a page number that's being typed.
let waiting = false;
const typing = () => upper.contains(document.activeElement) && document.activeElement.matches("input");
store.addEventListener("change", () => { if (typing()) waiting = true; else render(); });
upper.addEventListener("focusout", () => setTimeout(() => { if (waiting && !typing()) { waiting = false; render(); } }));
render();
store.sync();
