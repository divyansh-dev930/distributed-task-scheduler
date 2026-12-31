import test from "node:test";
import assert from "node:assert/strict";
import { transition, work } from "./public/engine.js";
const add = { op: "add", id: "task", n: 100, priority: 2, delay: 0 },
  claim = { op: "claim", worker: "abc12345" };
test("priority, deduplication and completion", () => {
  const q = [];
  for (const a of [add, add, { ...add, id: "other", priority: 5 }])
    transition(q, a, null, 0);
  assert.equal(q.length, 2);
  assert.equal(transition(q, claim, null, 1).result.lease.id, "other");
  transition(
    q,
    { ...claim, id: "other", op: "complete", token: 1, value: 25 },
    null,
    2,
  );
  assert.equal(q[1].status, "done");
  assert.equal(work(10000), 1229);
});
test("expiry, backoff, dead letter and fencing", () => {
  const q = [];
  const run = (a, t) => transition(q, a, null, t).result;
  run(add, 0);
  run(claim, 1);
  assert.equal(run(claim, 2).lease, null);
  run({}, 8001);
  assert.equal(run(claim, 8500).lease, null);
  run(claim, 9010);
  assert.throws(() =>
    run({ ...claim, op: "complete", token: 1, id: "task", value: 25 }, 9100),
  );
  run({}, 17010);
  run(claim, 19011);
  run({}, 28000);
  assert.equal(q[0].status, "dead");
  run({ op: "retry", id: "task" }, 28001);
  assert.equal(run(claim, 28001).lease.token, 4);
});

test("cancel fences a running worker and prevents reissue", () => {
  const q = [];
  const run = (a) => transition(q, a, null, 0).result;
  run(add);
  run(claim);
  run({ op: "cancel", id: add.id });
  assert.equal(run(claim).lease, null);
  assert.throws(() =>
    run({ ...claim, op: "complete", token: 1, id: add.id, value: 25 }),
  );
});
test("idempotency keys bind the payload", () => {
  const q = [];
  transition(q, add);
  assert.throws(() => transition(q, { ...add, n: 101 }));
});
