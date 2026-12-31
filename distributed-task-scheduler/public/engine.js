// Each browser is a worker. A lease number fences out late results.
export function work(n) {
  let total = 0;
  for (let x = 2; x <= n; x++) {
    let prime = true;
    for (let d = 2; d * d <= x; d++)
      if (x % d === 0) {
        prime = false;
        break;
      }
    if (prime) total++;
  }
  return total;
}
export function transition(previous, action, env, now = Date.now()) {
  const jobs = previous ?? [];
  let dirty = false,
    lease = null;
  for (const j of jobs) {
    if (j.status === "running" && now >= j.deadline) {
      j.status = j.attempt >= 3 ? "dead" : "queued";
      j.ready = now + 1000 * 2 ** (j.attempt - 1);
      dirty = true;
    }
  }
  const { op, id, worker, n, priority, delay } = action;
  const job = jobs.find((j) => j.id === id);
  if (
    op === "add" &&
    job &&
    (n !== job.n || priority !== job.priority || delay !== job.delay)
  )
    throw Error("This key already belongs to a different request.");
  if (op === "cancel") {
    if (!job || !["queued", "running"].includes(job.status))
      throw Error("Task cannot be cancelled");
    job.status = "cancelled";
    job.token++;
    dirty = true;
  }
  if (op === "add" && !job) {
    if (
      !/^[a-z0-9-]{1,30}$/.test(String(id)) ||
      typeof id !== "string" ||
      ![n, priority, delay].every(Number.isInteger) ||
      n < 2 ||
      n > 100000 ||
      priority < 1 ||
      priority > 5 ||
      delay < 0 ||
      delay > 600
    )
      throw Error("Invalid task parameters");
    if (jobs.length >= 80) throw Error("Room full. Start a new room.");
    jobs.push({
      id,
      n,
      priority,
      delay,
      status: "queued",
      attempt: 0,
      ready: now + delay * 1000,
      token: 0,
    });
    dirty = true;
  }
  if (op === "claim") {
    if (typeof worker !== "string" || !/^[a-f0-9]{8}$/.test(worker))
      throw Error("Invalid worker");
    lease =
      jobs
        .filter((j) => j.status === "queued" && j.ready <= now)
        .sort((a, b) => b.priority - a.priority || a.ready - b.ready)[0] ||
      null;
    if (lease) {
      lease.status = "running";
      lease.worker = worker;
      lease.deadline = now + 8000;
      lease.token++;
      lease.attempt++;
      dirty = true;
    }
  }
  if (op === "complete") {
    if (
      !job ||
      job.status !== "running" ||
      job.worker !== worker ||
      job.token !== action.token
    )
      throw Error("Stale lease discarded");
    if (action.value !== work(job.n)) throw Error("Invalid result");
    job.status = "done";
    job.value = action.value;
    dirty = true;
  }
  if (op === "retry" && job?.status === "dead") {
    job.status = "queued";
    job.attempt = 0;
    job.ready = now;
    dirty = true;
  }
  return { state: dirty ? jobs : null, result: { jobs, lease, now } };
}
