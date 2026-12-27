import test from "node:test";
import assert from "node:assert/strict";

const makeStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {} };

// A tiny stand-in for one GitHub repo.
const server = { private: true, files: {}, rev: 0, beforePut: null, fail: null };
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
globalThis.fetch = async (url, opts = {}) => {
  if (server.fail) return reply(server.fail, {});
  const name = url.split("/contents/")[1];
  if (!name) return reply(200, { private: server.private });
  if (opts.method !== "PUT") return server.files[name] ? reply(200, { ...server.files[name], encoding: "base64" }) : reply(404, {});
  if (server.beforePut) { const f = server.beforePut; server.beforePut = null; f(); }
  const body = JSON.parse(opts.body);
  if (server.files[name]?.sha !== body.sha) return reply(409, {});
  server.files[name] = { content: body.content, sha: `r${++server.rev}` };
  return reply(200, {});
};

const { Store, connect, clearConfig } = await import("../shared/store.js");
const phone = makeStorage(), laptop = makeStorage();
const on = (s) => { globalThis.localStorage = s; };
const titles = (s) => s.items.map((i) => i.title).sort();
const saved = () => JSON.parse(Buffer.from(server.files["books.json"].content, "base64").toString()).items;

test("a public data repo is refused", async () => {
  on(phone);
  server.private = false;
  await assert.rejects(connect("me/data", "t"), /public/);
  assert.equal(phone.getItem("shelf:github"), null);
  server.private = true;
});

test("two devices end up with both sets of edits", async () => {
  on(phone); await connect("me/data", "t");
  const a = new Store("books"); a.put({ id: "1", title: "드라마 é" }); await a.sync();
  assert.equal(a.state, "synced");
  on(laptop); await connect("me/data", "t");
  const b = new Store("books"); b.put({ id: "2", title: "Two" }); await b.sync();
  assert.deepEqual(titles(b), ["Two", "드라마 é"]);
  on(phone); await a.sync();
  assert.deepEqual(titles(a), ["Two", "드라마 é"]);
  a.remove(a.items.find((i) => i.id === "2")); await a.sync();
  on(laptop); await b.sync();
  assert.deepEqual(titles(b), ["드라마 é"]);
});

test("a save that collides with another device retries and keeps both", async () => {
  on(phone);
  const a = new Store("books");
  a.put({ id: "3", title: "Three" });
  server.beforePut = () => {
    const items = [...saved(), { id: "4", title: "Four", updatedAt: Date.now() }];
    server.files["books.json"] = { content: Buffer.from(JSON.stringify({ items })).toString("base64"), sha: "other" };
  };
  await a.sync();
  assert.equal(a.state, "synced");
  const live = saved().filter((i) => !i.deleted).map((i) => i.title);
  assert.ok(live.includes("Three") && live.includes("Four"));
});

test("an unreadable remote file is never overwritten", async () => {
  on(phone);
  const good = server.files["books.json"];
  server.files["books.json"] = { content: Buffer.from("{oops").toString("base64"), sha: "bad" };
  const a = new Store("books"); a.put({ id: "5", title: "Five" }); await a.sync();
  assert.equal(a.state, "error");
  assert.equal(server.files["books.json"].sha, "bad");
  server.files["books.json"] = good;
});

test("an expired token keeps local edits", async () => {
  on(phone);
  server.fail = 401;
  const a = new Store("books"); a.put({ id: "6", title: "Six" }); await a.sync();
  assert.match(a.error, /expired/);
  assert.ok(titles(new Store("books")).includes("Six"));
  server.fail = null;
  clearConfig();
});
