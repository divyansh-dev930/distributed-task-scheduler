import { transition } from "../public/engine.js";
import type { Context } from "./context.ts";
export const features = "leases";
export function handle({ db, id, data, action, env, now }: Context) {
  if (action.op === "audit")
    return {
      result: db
        .prepare(
          "SELECT kind, detail, ts FROM events WHERE room=? ORDER BY seq DESC LIMIT 25",
        )
        .all(id),
    };
  if (
    !["claim", "complete", "get", "cancel", "add", "retry"].includes(action.op)
  )
    throw Error("Invalid operation");
  const before = new Map((data ?? []).map((j) => [j.id, j.status]));
  const out = transition(data, action, env, now);
  const detail = out.result.jobs
    .filter((j) => before.get(j.id) !== j.status)
    .map((j) => ({ id: j.id, to: j.status, attempt: j.attempt }));
  return { ...out, detail };
}
