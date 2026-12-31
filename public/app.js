import { $, show, online, post, read, save, item, download } from "./ui.js";
import { transition, work } from "./engine.js";
if (!/^#[a-f0-9]{20}$/.test(location.hash))
  history.replaceState(
    null,
    "",
    "#" + crypto.randomUUID().replaceAll("-", "").slice(0, 20),
  );
addEventListener("hashchange", () => location.reload());
const room = location.hash.slice(1),
  cloud = await online(),
  worker = crypto.randomUUID().slice(0, 8),
  key = (cloud ? "shared" : "tabs") + room;
$("app").innerHTML =
  `<div class="grid"><div><article><h2>Schedule a prime count</h2>
<label>Idempotency key<input id="id" value="job-1" maxlength="30"></label>
<label>Count primes up to (2–100,000)<input id="n" type="number" value="10000"></label>
<div class="row"><label>Priority (5 first)<input id="priority" type="number" value="3"></label><label>Delay (0–600s)<input id="delay" type="number" value="0"></label></div>
<button id="add">Enqueue</button><p>Repeat a request safely with the same key. Changed parameters require a new key.</p></article>
<article><h2 id="name"></h2><p>One tab per worker. A dropped result expires in 8s. Three failed leases move a job to the dead-letter queue.</p>
<div class="row"><button id="claim">Run one</button><button id="drop" class="alt">Claim & drop</button><button id="tab" class="alt">Open worker</button></div><p id="event"></p></article></div>
<article><h2>Queue activity</h2><div class="row"><button id="copy" class="alt">Copy room</button><button id="export" class="alt">Export</button><a href="./">New room</a></div><p id="stats"></p><div id="jobs"></div></article></div>`;
$("name").textContent = "Worker " + worker;
show(
  cloud
    ? "Shared room · anyone with this URL can operate this queue"
    : "Local room · workers share state across tabs on this device",
);
let list = [],
  serial = Promise.resolve();
function send(action) {
  const promise = serial.then(async () => {
    const r = cloud
      ? await post(room, action)
      : await navigator.locks.request(key, () => {
          const { state, result } = transition(read(key, []), action);
          if (state) save(key, state);
          return result;
        });
    list = r.jobs;
    $("jobs").replaceChildren();
    $("stats").textContent = list.length
      ? list.filter((j) => j.status === "done").length +
        " of " +
        list.length +
        " complete"
      : "Enqueue a job to get started.";
    for (const j of list) {
      const remaining = Math.ceil(
        ((j.status === "running" ? j.deadline : j.ready) - r.now) / 1000,
      );
      const note =
        j.status === "done"
          ? j.value + " primes"
          : remaining > 0 && ["running", "queued"].includes(j.status)
            ? remaining + "s"
            : "";
      item(
        "jobs",
        j.id +
          " · P" +
          j.priority +
          " · " +
          j.status +
          " " +
          note +
          "\nπ(" +
          j.n +
          ") · attempt " +
          j.attempt +
          " · " +
          (j.worker || "unassigned"),
        j.status === "dead"
          ? { Retry: () => send({ op: "retry", id: j.id }) }
          : ["queued", "running"].includes(j.status)
            ? { Cancel: () => send({ op: "cancel", id: j.id }) }
            : {},
      );
    }
    return r;
  });
  serial = promise.catch((e) => {
    $("event").textContent = e.message;
  });
  return promise;
}
$("add").onclick = async () => {
  await send({
    op: "add",
    id: $("id").value,
    n: +$("n").value,
    priority: +$("priority").value,
    delay: +$("delay").value,
  });
  $("id").value = "job-" + (list.length + 1);
};
async function run(drop) {
  const { lease } = await send({ op: "claim", worker });
  if (!lease) {
    $("event").textContent = "No ready jobs";
    return;
  }
  $("event").textContent = (drop ? "Dropped " : "Claimed ") + lease.id;
  if (drop) return;
  await new Promise((r) => setTimeout(r, 650));
  await send({
    op: "complete",
    worker,
    id: lease.id,
    token: lease.token,
    value: work(lease.n),
  });
  $("event").textContent = "Completed " + lease.id;
}
$("claim").onclick = () => run(false);
$("drop").onclick = () => run(true);
$("export").onclick = () => download("queue.json", list);
$("tab").onclick = () => window.open(location.href, "_blank", "noopener");
$("copy").onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  $("event").textContent = "URL copied";
};
await send({ op: "get" });
$("id").value = "job-" + (list.length + 1);
setInterval(
  () => {
    if (!document.hidden) send({ op: "get" });
  },
  cloud ? 3500 : 900,
);
if (cloud && (await (await fetch("./api")).json()).features === "leases") {
  const panel = document.createElement("article");
  panel.innerHTML =
    '<h2>Operations</h2><p>Start a worker from this repository in a separate terminal.</p><pre id="command"></pre><button id="audit">Inspect transitions</button><pre id="events"></pre>';
  $("app").append(panel);
  $("command").textContent = "node backend/agent.ts " + room;
  $("audit").onclick = async () => {
    $("events").textContent =
      (await post(room, { op: "audit" }))
        .map(
          (e) =>
            new Date(e.ts).toLocaleTimeString() + " " + e.kind + " " + e.detail,
        )
        .join("\n") || "No transitions yet.";
  };
}
