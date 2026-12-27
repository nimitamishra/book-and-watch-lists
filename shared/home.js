import { h, Store, pageHeader } from "./ui.js";
import { daysUntil, isUpcoming } from "./model.js";
import { inProgress, pickupRow } from "./pickup.js";
import { openEditor } from "./editor.js";

const stores = [new Store("books"), new Store("watch")];
const body = h("div");

function render() {
  const [books, watch] = stores.map((s) => s.items);
  const next = books.concat(watch).filter((i) => isUpcoming(i)).sort((a, b) => (a.releaseDate < b.releaseDate ? -1 : 1))[0];
  const rows = stores.flatMap((s) => inProgress(s.items).map((item) => ({ item, s })))
    .sort((a, b) => b.item.updatedAt - a.item.updatedAt);
  const tally = (items, done) => items.length
    ? `${items.filter((i) => i.status === "finished").length} ${done}, ${items.filter((i) => ["want", "again"].includes(i.status)).length} up next`
    : "Nothing added yet";
  body.replaceChildren(
    h("nav", { class: "shell doors", "aria-label": "Open a list" },
      h("a", { href: "books/" }, h("strong", {}, "Booklist"), h("span", {}, tally(books, "read"))),
      h("a", { href: "watch/" }, h("strong", {}, "Watchlist"), h("span", {}, tally(watch, "watched")))),
    next ? h("p", { class: "shell next-out" }, h("strong", {}, next.title), ` comes out in ${daysUntil(next.releaseDate)} days.`) : "",
    rows.length ? h("section", { class: "shell section" }, h("h2", {}, "Where you left off"),
      rows.map(({ item, s }) => pickupRow(item, s.kind, s, (i) => openEditor(s, i)))) : "");
}

document.getElementById("app").append(pageHeader("home", "./", stores), h("main", {}, h("h1", { class: "shell" }, "Books and watchlist"), body));
let waiting = false;
const typing = () => body.contains(document.activeElement) && document.activeElement.matches("input");
body.addEventListener("focusout", () => setTimeout(() => { if (waiting && !typing()) { waiting = false; render(); } }));
for (const s of stores) {
  s.addEventListener("change", () => { if (typing()) waiting = true; else render(); });
  s.sync();
}
render();
