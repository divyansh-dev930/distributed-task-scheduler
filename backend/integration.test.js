import test from "node:test";
import assert from "node:assert/strict";
import { build } from "./server.ts";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
async function start(t, filename = ":memory:") {
  const s = build(filename, { OWNER_KEY: "local-test" });
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const url = "http://127.0.0.1:" + s.address().port;
  const close = async () => {
    if (!s.listening) return;
    const done = once(s, "close");
    s.close();
    s.closeAllConnections();
    await done;
  };
  t.after(close);
  async function post(id, body) {
    const r = await fetch(url + "/api/" + id, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const v = await r.json();
    if (!r.ok) throw Error(v.error);
    return v;
  }
  return { url, post, close };
}
test("serves UI, metrics and rejects malformed operations", async (t) => {
  const { url, post } = await start(t);
  assert.equal((await fetch(url)).status, 200);
  await assert.rejects(post("room", {}));
  assert.match(
    await (await fetch(url + "/metrics")).text(),
    /app_errors_total 1/,
  );
});
import { processOne } from "./agent.ts";
const job = { op: "add", id: "first", priority: 3, delay: 0, n: 10000 };
test("eight workers racing for one job produce one accepted result", async (t) => {
  const { url, post } = await start(t);
  await Promise.all(Array.from({ length: 8 }, () => post("lab", job)));
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      processOne(url, "lab", String(i).padStart(8, "0")),
    ),
  );
  assert.deepEqual(results.filter(Boolean), ["first"]);
  assert.equal((await post("lab", { op: "get" })).jobs[0].value, 1229);
  assert.equal((await post("lab", { op: "audit" })).length, 3);
});
test("persisted queue survives coordinator restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "queue-")),
    path = join(dir, "test.sqlite");
  try {
    const a = await start(t, path);
    await a.post("lab", job);
    await a.close();
    const b = await start(t, path);
    assert.equal((await b.post("lab", { op: "get" })).jobs.length, 1);
    await b.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
