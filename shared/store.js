// Lists live in localStorage first. If a private GitHub repo is connected,
// each list is also one JSON file there, merged in both directions.
import { merge, normalize, parseFile, serialize } from "./model.js";

const CONFIG_KEY = "shelf:github";
const dataKey = (kind) => `shelf:${kind}`;
const API = "https://api.github.com";

export function getConfig() {
  try {
    return JSON.parse(localStorage.getItem(CONFIG_KEY));
  } catch {
    return null;
  }
}
export const clearConfig = () => localStorage.removeItem(CONFIG_KEY);

async function gh(config, path, options = {}) {
  const res = await fetch(`${API}/repos/${config.repo}${path}`, {
    ...options,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (res.ok) return res.json();
  const err = new Error(
    res.status === 401
      ? "GitHub says the token is wrong or expired. Reconnect with a new one."
      : res.status === 403
        ? "The token can't write to that repo, or GitHub is rate limiting. Check it has Contents: Read and write."
        : res.status === 404
          ? "GitHub can't find that repo with this token."
          : `GitHub returned an error (${res.status}).`,
  );
  err.status = res.status;
  throw err;
}

// The data repo has to be private: it holds the lists, notes and links.
export async function connect(repo, token) {
  const config = { repo: repo.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/?$/, ""), token: token.trim() };
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.repo)) throw new Error("Write the repo as owner/name.");
  if (!config.token) throw new Error("Paste a token to connect.");
  const info = await gh(config, "");
  if (!info.private) throw new Error("That repo is public, so anyone could read your lists. Use a private one.");
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

const encode = (str) => {
  let bin = "";
  for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b);
  return btoa(bin);
};
const decode = (b64) =>
  new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

export class Store extends EventTarget {
  constructor(kind) {
    super();
    this.kind = kind;
    this.all = this.read();
    this.state = getConfig() ? "pending" : "local";
    this.error = "";
    this.running = false;
    this.again = false;
    addEventListener("storage", (e) => {
      if (e.key === dataKey(kind)) {
        this.all = merge(this.all, this.read());
        this.emit("change");
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (getConfig()) this.sync();
    });
    addEventListener("online", () => this.sync());
  }

  read() {
    const raw = localStorage.getItem(dataKey(this.kind));
    if (!raw) return [];
    try {
      return parseFile(raw, this.kind);
    } catch {
      // Keep the unreadable copy instead of silently overwriting it.
      localStorage.setItem(`${dataKey(this.kind)}:unreadable`, raw);
      return [];
    }
  }

  get items() {
    return this.all.filter((i) => !i.deleted);
  }

  emit(name) {
    this.dispatchEvent(new Event(name));
  }

  setState(state, error = "") {
    this.state = state;
    this.error = error;
    this.emit("status");
  }

  write(items) {
    // Merge with what's on disk so a second open tab never loses an edit.
    this.all = merge(items, this.read());
    localStorage.setItem(dataKey(this.kind), serialize(this.all));
  }

  put(...changed) {
    const known = new Map(this.all.map((i) => [i.id, i.updatedAt]));
    const stamped = changed.map((item) =>
      // Always newer than the copy it replaces, even if this device's clock is behind.
      normalize({ ...item, updatedAt: Math.max(Date.now(), (known.get(item.id) ?? 0) + 1) }, this.kind),
    );
    const ids = new Set(stamped.map((i) => i.id));
    this.write([...this.all.filter((i) => !ids.has(i.id)), ...stamped]);
    this.emit("change");
    if (getConfig()) {
      this.setState("pending");
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.sync(), 1200);
    }
  }

  remove(item) {
    this.put({ ...item, deleted: true });
  }

  importItems(items) {
    this.write([...this.all, ...items]);
    this.emit("change");
    this.sync();
  }

  async sync() {
    const config = getConfig();
    if (!config) return this.setState("local");
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    this.setState("syncing");
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await this.syncOnce(config);
          break;
        } catch (e) {
          // Another device saved between our read and write: read again and merge.
          if (![409, 422].includes(e.status) || attempt >= 3) throw e;
        }
      }
      this.setState("synced");
    } catch (e) {
      this.setState("error", e.status || e instanceof SyntaxError || e.known ? e.message : "Couldn't reach GitHub. Your changes are safe on this device.");
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        this.sync();
      }
    }
  }

  async syncOnce(config) {
    const path = `/contents/${this.kind}.json`;
    let remote = [];
    let sha;
    try {
      const file = await gh(config, path);
      if (file.encoding !== "base64") throw Object.assign(new Error("The saved file is too large to sync."), { known: true });
      remote = parseFile(decode(file.content), this.kind);
      sha = file.sha;
    } catch (e) {
      if (e.status !== 404) throw e; // 404 = nothing saved yet
    }
    const before = serialize(this.all);
    this.write([...this.all, ...remote]);
    const merged = serialize(this.all);
    if (merged !== before) this.emit("change");
    if (sha && merged === serialize(remote)) return;
    if (!sha && !this.all.length) return;
    await gh(config, path, {
      method: "PUT",
      body: JSON.stringify({ message: `Update ${this.kind}`, content: encode(merged), ...(sha && { sha }) }),
    });
  }
}
