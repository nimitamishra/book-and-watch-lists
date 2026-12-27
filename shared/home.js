import { h, Store, connectHint, cover, pageHeader } from "./ui.js";
import { daysUntil, isUpcoming } from "./model.js";
import { inProgress, pickupRow } from "./pickup.js";
import { openEditor } from "./editor.js";

const lists = [new Store("books"), new Store("watch"), new Store("podcasts")];
const favorites = new Store("favorites");
const stores = [...lists, favorites];
const body = h("div");

// Three covers from the list, fanned out; most recently touched first.
const fan = (items) => h("div", { class: "fan", "aria-hidden": "true" },
  items.filter((i) => i.cover).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3).map((i) => cover(i)));

function render() {
  const [books, watch, podcasts] = lists.map((s) => s.items);
  const next = books.concat(watch).filter((i) => isUpcoming(i)).sort((a, b) => (a.releaseDate < b.releaseDate ? -1 : 1))[0];
  const rows = lists.flatMap((s) => inProgress(s.items).map((item) => ({ item, s })))
    .sort((a, b) => b.item.updatedAt - a.item.updatedAt);
  const tally = (items, done) => items.length
    ? `${items.filter((i) => i.status === "finished").length} ${done}, ${items.filter((i) => ["want", "again"].includes(i.status)).length} up next`
    : "Nothing added yet";
  body.replaceChildren(
    h("nav", { class: "shell doors", "aria-label": "Open a list" },
      h("a", { href: "books/" }, fan(books), h("strong", {}, "Booklist"), h("span", {}, tally(books, "read"))),
      h("a", { href: "watch/" }, fan(watch), h("strong", {}, "Watchlist"), h("span", {}, tally(watch, "watched"))),
      h("a", { href: "podcasts/" }, fan(podcasts), h("strong", {}, "Podcasts"), h("span", {}, tally(podcasts, "listened"))),
      h("a", { href: "favorites/" }, fan(favorites.items.map((f) => ({ ...f, title: f.name, cover: f.image }))), h("strong", {}, "Favorites"), h("span", {}, favorites.items.length
        ? ["character", "actor"].map((t) => [favorites.items.filter((f) => f.type === t).length, t]).map(([n, t]) => `${n} ${t}${n === 1 ? "" : "s"}`).join(", ")
        : "Nothing added yet"))),
    !books.length && !watch.length && !podcasts.length && connectHint(stores) ? h("div", { class: "shell hint" }, connectHint(stores)) : "",
    next ? h("p", { class: "shell next-out" }, h("strong", {}, next.title), ` comes out in ${daysUntil(next.releaseDate)} days.`) : "",
    rows.length ? h("section", { class: "shell section" }, h("h2", {}, "Where you left off"),
      rows.map(({ item, s }, n) => pickupRow(item, s.kind, s, (i) => openEditor(s, i), n === 0))) : "");
}

document.getElementById("app").append(pageHeader("home", "./", stores), h("main", {}, h("h1", { class: "shell home-title" }, "What I'm into"), body));
let waiting = false;
const typing = () => body.contains(document.activeElement) && document.activeElement.matches("input");
body.addEventListener("focusout", () => setTimeout(() => { if (waiting && !typing()) { waiting = false; render(); } }));
for (const s of stores) {
  s.addEventListener("change", () => { if (typing()) waiting = true; else render(); });
  s.sync();
}
render();
