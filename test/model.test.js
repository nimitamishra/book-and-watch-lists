import test from "node:test";
import assert from "node:assert/strict";
import { onLists, splitTags, tagCounts, bySeries, daysUntil, merge, normalize, safeUrl, serialize, parseFile, withProgress, withStatus } from "../shared/model.js";
import { SERIES, toItems } from "../books/series.js";

const book = (o) => normalize({ id: "a", title: "A", ...o }, "books");

test("newest edit wins in either order, including deletions", () => {
  const old = book({ at: 10, updatedAt: 1 });
  const gone = book({ deleted: true, updatedAt: 2 });
  assert.equal(merge([old], [gone])[0].deleted, true);
  assert.equal(merge([gone], [old])[0].deleted, true);
});
test("files survive a round trip", () => {
  const items = [book({ notes: "Café 드라마 🗡️", links: [{ label: "pdf", url: "example.com/a.pdf" }] })];
  assert.deepEqual(parseFile(serialize(items), "books"), items);
});
test("unsafe links are dropped", () => {
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,x"), "");
  assert.equal(safeUrl("example.com/x"), "https://example.com/x");
  assert.equal(safeUrl("localhost:3000/x"), "https://localhost:3000/x");
});
test("starting a reread resets the page but keeps the read count", () => {
  const done = book({ status: "finished", at: 370, total: 370, times: 1, finishedAt: "2020-01-01" });
  const re = withStatus(done, "reading", "2026-12-27");
  assert.deepEqual([re.at, re.times, re.startedAt], [0, 1, "2026-12-27"]);
  const again = withStatus(re, "finished", "2027-01-05");
  assert.deepEqual([again.at, again.times, again.finishedAt], [370, 2, "2027-01-05"]);
});
test("pausing and resuming keeps the page", () => {
  const p = withStatus(book({ status: "reading", at: 88, total: 300 }), "paused");
  assert.equal(withStatus(p, "reading").at, 88);
});
test("queueing then un-queueing a reread doesn't add a read", () => {
  const q = withStatus(book({ status: "finished", times: 1 }), "again");
  assert.equal(withStatus(q, "finished").times, 1);
});
test("progress can't pass the end", () => assert.equal(withProgress(book({}), "999", "300").at, 300));
test("series sort by number, with halves", () => {
  const items = toItems(SERIES[0], "again", "2026-12-27").map((i) => normalize(i, "books")).reverse();
  assert.deepEqual(bySeries(items)[0].items.map((i) => i.seriesNo), [1, 1.5, 2, 3, 3.5, 4]);
  const liar = items.find((i) => i.title === "Liar's Rule");
  assert.deepEqual([liar.status, liar.times], ["want", 0]);
});
test("countdown", () => assert.equal(daysUntil("2027-07-27", "2026-12-27"), 212));
test("sorting an imported title", () => {
  const u = book({ status: "unsorted" });
  const seen = withStatus(u, "finished", "2026-12-27");
  assert.deepEqual([seen.status, seen.times, seen.finishedAt], ["finished", 1, ""]); // read, but no made-up date
  assert.equal(withStatus(u, "want").times, 0);
});
test("favorites keep their fields and drop unsafe photos", () => {
  const f = normalize({ type: "actor", name: "Someone", why: "The voice", tags: ["Loyal", "loyal", ""], works: ["A"], image: "javascript:x" }, "favorites");
  assert.deepEqual([f.type, f.why, f.tags, f.works, f.image], ["actor", "The voice", ["loyal"], ["A"], ""]);
  assert.deepEqual(parseFile(serialize([f]), "favorites"), [f]);
});
test("traits are counted, most common first", () => {
  assert.deepEqual(splitTags("Loyal, clever,, loyal "), ["loyal", "clever"]);
  const favs = [["clever"], ["loyal", "clever"]].map((tags) => normalize({ name: "x", tags }, "favorites"));
  assert.deepEqual(tagCounts(favs), [["clever", 2], ["loyal", 1]]);
});
test("favorites match titles despite punctuation", () => {
  const f = normalize({ type: "actor", name: "x", works: ["Hometown Cha Cha Cha", "마이 데몬"] }, "favorites");
  const lists = ["Hometown Cha-Cha-Cha", "마이 데몬", "Other"].map((title, i) => book({ id: String(i), title }));
  assert.deepEqual(onLists(f, lists).map((i) => i.id), ["0", "1"]);
});
test("topics are saved and counted, and older entries without them still load", () => {
  assert.deepEqual(book({}).topics, []);
  const items = [book({ topics: ["Robotics"] }), book({ id: "b", topics: ["robotics", "spiritual"] })];
  assert.deepEqual(tagCounts(items, "topics"), [["robotics", 2], ["spiritual", 1]]);
});
test("every suggestion loads cleanly", async () => {
  const { IDEAS } = await import("../shared/ideas.js");
  for (const [kind, list] of Object.entries(IDEAS)) for (const i of list) {
    const n = normalize(i, kind);
    assert.deepEqual([n.id, n.title, n.cover, n.topics, n.status], [i.id, i.title, i.cover, i.topics, "want"]);
  }
});
test("owning is only kept for books, and only known values", () => {
  assert.deepEqual(["own", "want", "maybe", undefined].map((own) => book({ own }).own), ["own", "want", "", ""]);
  assert.equal(normalize({ title: "x", own: "own" }, "watch").own, "");
});
