import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { work } from "../public/engine.js";
export async function processOne(origin: string, room: string, worker: string) {
  const send = async (action: object) => {
    const r = await fetch(origin + "/api/" + room, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...action, worker }),
      signal: AbortSignal.timeout(5000),
    });
    const payload = await r.json();
    if (!r.ok) throw Error(payload.error);
    return payload;
  };
  const { lease } = await send({ op: "claim" });
  if (!lease) return null;
  await send({
    op: "complete",
    id: lease.id,
    token: lease.token,
    value: work(lease.n),
  });
  return lease.id;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const id = randomUUID().slice(0, 8);
  const room = (process.argv[2] || process.env.ROOM || "0123456789abcdefabcd")
    .split("#")
    .pop();
  if (!/^[a-f0-9]{20}$/.test(room))
    throw Error("Pass the scheduler room ID or its full URL");
  let stop = false;
  process.on("SIGTERM", () => {
    stop = true;
  });
  process.on("SIGINT", () => {
    stop = true;
  });
  console.log("Worker", id, "watching", room);
  let delay = 250;
  while (!stop) {
    try {
      const job = await processOne(
        process.env.ORIGIN || "http://127.0.0.1:8080",
        room,
        id,
      );
      if (job) console.log("Completed", job);
      delay = job ? 10 : Math.min(delay * 2, 2000);
    } catch (e) {
      console.error(String(e));
      delay = Math.min(delay * 2, 5000);
    }
    await sleep(delay + Math.random() * 100);
  }
}
