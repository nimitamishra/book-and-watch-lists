import { h, cover, ago } from "./ui.js";
import { progress, withProgress, withStatus } from "./model.js";

export function linkButtons(item) {
  return item.links.map((l) =>
    h("a", { class: "link", href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.label || new URL(l.url).hostname.replace(/^www\./, "")));
}

export function whereAt(item, kind) {
  const bits = [];
  if (kind === "books") {
    if (item.at) bits.push(item.total ? `page ${item.at} of ${item.total}` : `page ${item.at}`);
  } else if (item.type !== "Movie") {
    if (item.season) bits.push(`season ${item.season}`);
    if (item.at) bits.push(item.total ? `episode ${item.at} of ${item.total}` : `episode ${item.at}`);
  }
  if (item.spot) bits.push(item.spot);
  return bits.join(", ");
}

// The things you're in the middle of, each with its bookmark and a one-tap update.
export function pickupRow(item, kind, store, open, lead = false) {
  const pct = progress(item);
  const books = kind === "books";
  const podcast = kind === "podcasts";
  const film = kind === "watch" && item.type === "Movie";
  const unit = books ? "Page" : "Episode";
  const at = h("input", { type: "number", inputmode: "numeric", min: "0", value: item.at || "", placeholder: "0", "aria-label": `${unit} you're on in ${item.title}` });
  const total = h("input", { type: "number", inputmode: "numeric", min: "0", value: item.total || "", placeholder: "?", "aria-label": `Total ${books ? "pages" : "episodes"} in ${item.title}` });
  const spot = h("input", { class: "spot", value: item.spot, placeholder: books ? "chapter or scene" : podcast ? "episode title or time" : "time, like 41:20", "aria-label": `Exact spot in ${item.title}` });
  const save = () => store.put({ ...withStatus(withProgress(item, at.value, total.value), "reading"), spot: spot.value });
  const field = { onchange: save };
  for (const input of [at, total, spot]) input.addEventListener("change", field.onchange);

  return h("article", { class: `pickup${lead ? " lead" : ""}${podcast ? " square" : ""}` },
    // The first one is lit by its own cover.
    lead && item.cover && h("div", { class: "glow", "aria-hidden": "true" }, h("img", { src: item.cover, alt: "" })),
    h("button", { type: "button", class: "cover-button", onclick: () => open(item), "aria-label": `Edit ${item.title}` }, cover(item, "large")),
    h("div", { class: "pickup-body" },
      h("h3", {}, h("button", { type: "button", class: "title-button", onclick: () => open(item) }, item.title)),
      h("p", { class: "muted" }, [item.creator, item.updatedAt > 1e12 && (item.status === "paused" ? `left off ${ago(item.updatedAt)}` : `updated ${ago(item.updatedAt)}`)].filter(Boolean).join(" · ")),
      pct !== null && !film && h("div", { class: "through" }, h("div", { class: "edge", vars: { "--p": pct }, "aria-hidden": "true" }, h("i")), h("span", {}, `${Math.round(pct * 100)}%`)),
      h("div", { class: "row spot-row" },
        !film && h("label", { class: "inline" }, unit, at, !podcast && ["of", total]),
        spot,
        !books && !film && h("button", { type: "button", onclick: () =>
          store.put({ ...withStatus(withProgress(item, item.at + 1), "reading"), spot: "" }) }, "+1 episode")),
      h("div", { class: "row" },
        linkButtons(item),
        h("button", { type: "button", class: "quiet", onclick: () => store.put(withStatus(item, "finished")) }, "Finished"),
        item.status === "reading" && h("button", { type: "button", class: "quiet", onclick: () => store.put(withStatus(item, "paused")) }, "Leaving it for now"))));
}

export const inProgress = (items) =>
  items.filter((i) => i.status === "reading" || i.status === "paused")
    .sort((a, b) => (a.status === b.status ? b.updatedAt - a.updatedAt : a.status === "reading" ? -1 : 1));
