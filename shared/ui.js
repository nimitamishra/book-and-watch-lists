import { Store, clearConfig, connect, getConfig } from "./store.js";
import { localDate, parseFile, serialize } from "./model.js";

// Everything on the page is built with text nodes, never HTML strings.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value") el.value = v;
    else if (k === "vars") for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const shortDate = (iso) =>
  new Date(`${iso}T12:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export function ago(ms) {
  const days = Math.floor((Date.now() - ms) / 86400000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 45) return `${days} days ago`;
  return `${Math.round(days / 30.4)} months ago`;
}

// The title sits underneath, so a slow or missing picture still looks like a book.
export function cover(item, size = "") {
  const box = h("span", { class: `cover ${size}`, "aria-hidden": "true" }, h("span", {}, item.title));
  if (item.cover) {
    // Open Library serves a sharper file for the biggest size.
    const src = size !== "large" ? item.cover : item.cover.replace(/(covers\.openlibrary\.org\/.+)-M\.jpg$/, "$1-L.jpg");
    const img = h("img", { src, alt: "", decoding: "async", loading: size === "large" ? "eager" : "lazy" });
    img.addEventListener("error", () => img.remove(), { once: true });
    box.append(img);
  }
  return box;
}

let toastTimer;
export function toast(message, action) {
  document.querySelector(".toast")?.remove();
  clearTimeout(toastTimer);
  const el = h("div", { class: "toast", role: "status" }, message,
    action && h("button", { type: "button", onclick: () => { action.run(); el.remove(); } }, action.label));
  document.body.append(el);
  toastTimer = setTimeout(() => el.remove(), 7000);
}

export function dialog(title, ...content) {
  const d = h("dialog", { "aria-label": title },
    h("header", { class: "dialog-head" }, h("h2", {}, title),
      h("button", { type: "button", class: "quiet", onclick: () => d.close() }, "Close")),
    ...content);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("mousedown", (e) => { if (e.target === d) d.dataset.outside = "1"; else delete d.dataset.outside; });
  d.addEventListener("click", (e) => { if (e.target === d && d.dataset.outside && !d.querySelector("form[data-dirty]")) d.close(); });
  document.body.append(d);
  d.showModal();
  return d;
}

const LABELS = {
  local: "Only on this device",
  pending: "Saving",
  syncing: "Saving",
  synced: "Synced",
  error: "Not synced",
};

export function syncButton(stores) {
  const button = h("button", { type: "button", class: "sync", onclick: () => openSync(stores) });
  const update = () => {
    const order = ["error", "syncing", "pending", "local", "synced"];
    const state = order.find((s) => stores.some((x) => x.state === s));
    button.dataset.state = state;
    button.textContent = LABELS[state];
  };
  stores.forEach((s) => s.addEventListener("status", update));
  update();
  return button;
}

// Shown with empty lists: a new device looks empty until it's connected.
export function connectHint(stores) {
  if (getConfig()) return null;
  return h("p", { class: "muted" }, "Already have lists saved? This device isn't connected to them yet. ",
    h("button", { type: "button", onclick: () => openSync(stores) }, "Connect"));
}

function openSync(stores) {
  const config = getConfig();
  const failed = stores.find((s) => s.state === "error");
  const status = h("p", { class: "form-status", role: "status" }, failed?.error || "");
  const body = h("div", { class: "stack" });

  if (config) {
    body.append(
      h("p", {}, "Saving to ", h("strong", {}, config.repo), "."),
      status,
      h("div", { class: "row" },
        h("button", { type: "button", class: "primary", onclick: async () => {
          status.textContent = "Syncing";
          await Promise.all(stores.map((s) => s.sync()));
          status.textContent = stores.find((s) => s.state === "error")?.error || "Up to date.";
        } }, "Sync now"),
        h("button", { type: "button", onclick: () => {
          clearConfig();
          stores.forEach((s) => s.sync());
          d.close();
          toast("Disconnected. This device keeps its copy.");
        } }, "Disconnect this device")),
    );
  } else {
    const tokenUrl = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
      name: "Booklist and watchlist", description: "Saves my lists to one private repo", contents: "write", expires_in: "365" })}`;
    const repo = h("input", { name: "repo", required: true, placeholder: "your-name/your-private-repo", autocapitalize: "none", spellcheck: "false" });
    const token = h("input", { name: "token", type: "password", required: true, autocomplete: "off" });
    body.append(
      h("p", {}, "Your lists are saved in this browser. Connect a private GitHub repo to use them on your phone and laptop."),
      h("ol", {},
        h("li", {}, h("a", { href: "https://github.com/new", target: "_blank", rel: "noopener" }, "Make a private repo"), " for the lists, if you don't have one yet."),
        h("li", {}, h("a", { href: tokenUrl, target: "_blank", rel: "noopener" }, "Make a token"), ". Choose “Only select repositories” and pick just that repo."),
        h("li", {}, "Paste both here. The token stays in this browser.")),
      h("form", { class: "stack", onsubmit: async (e) => {
        e.preventDefault();
        const submit = e.submitter;
        submit.disabled = true;
        status.textContent = "Connecting";
        try {
          await connect(repo.value, token.value);
          await Promise.all(stores.map((s) => s.sync()));
          const bad = stores.find((s) => s.state === "error");
          if (bad) status.textContent = bad.error;
          else { d.close(); toast("Connected. Changes now save to GitHub."); }
        } catch (err) {
          status.textContent = err instanceof TypeError ? "Couldn't reach GitHub. Check your connection." : err.message;
        } finally {
          submit.disabled = false;
        }
      } },
      h("label", {}, "Private repo", repo), h("label", {}, "Token", token), status,
      h("button", { class: "primary" }, "Connect")),
    );
  }

  const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async () => {
    try {
      const data = JSON.parse(await file.files[0].text());
      for (const s of stores) if (data[s.kind]) s.importItems(parseFile(data[s.kind], s.kind));
      d.close();
      toast("Backup restored. Newer edits on this device were kept.");
    } catch {
      status.textContent = "That file isn't a backup from this app.";
    }
  } });
  body.append(h("div", { class: "row backup" },
    h("button", { type: "button", class: "quiet", onclick: () => {
      const data = Object.fromEntries(stores.map((s) => [s.kind, JSON.parse(serialize(s.all))]));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      h("a", { href: url, download: `${stores.map((s) => s.kind).join("-")}-${localDate()}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } }, "Download a backup"),
    h("button", { type: "button", class: "quiet", onclick: () => file.click() }, "Restore a backup"), file));
  const d = dialog(config ? "Sync" : "Use this on all your devices", body);
}

export function pageHeader(current, root, stores, action) {
  const link = (kind, href, label) => h("a", { href, "aria-current": current === kind && "page" }, label);
  return h("header", { class: "top shell" },
    h("nav", { "aria-label": "Lists" }, link("home", root, "Home"), link("books", `${root}books/`, "Books"), link("watch", `${root}watch/`, "Watching"), link("podcasts", `${root}podcasts/`, "Podcasts"), link("favorites", `${root}favorites/`, "Favorites")),
    h("div", { class: "row" }, syncButton(stores), action));
}

export { Store };
