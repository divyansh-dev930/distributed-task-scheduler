# Distributed Task Scheduler

Dispatch delayed jobs to independent workers and inspect the sequence of claims, retries, cancellations and completions.

![Application walkthrough](docs/system.png)

## Reproduce the worker race

Start the local API below. In the browser, enqueue a job and copy the command from **Operations** into two separate terminals in this repository. The agents request leases, compute prime counts and submit results. Use **Inspect transitions** to review the last 25 changes. If running Compose instead, use `docker compose up --build --scale worker=2` and open http://127.0.0.1:8080/#0123456789abcdefabcd so both agents use the same room.

The coordinator serializes state changes with SQLite transactions. Workers use jittered polling, and expired leases become eligible again on later requests. An old lease token cannot complete a job after another worker has reclaimed it. A logical result may be accepted once even though computation can repeat. The coordinator verifies prime counts by recomputing them, which limits throughput for CPU-heavy work.

The integration suite races eight clients and restarts the coordinator with a saved queue. The benchmark measures state reads for a one-job room, not jobs completed per second.

## Run the integrated service

Use Node.js 24.12 or newer. There are no application packages to install. Run the commands from the repository root.

```powershell
npm.cmd test
npm.cmd run bench
npm.cmd start
```

Open http://127.0.0.1:8080/ locally. Inspect /health and /metrics for status and Prometheus-format process counters. Alternatively, run `docker compose up --build` with Docker running. Use one project at a time on port 8080. Docker stores SQLite state on a named volume, separate from the Node application's local.sqlite file.

The TypeScript API uses Node's built-in SQLite with write-ahead logging. All requests in one process share a synchronous connection. Run only on a trusted development machine. Key limitations include a single coordinator and no tenant isolation, public rate controls or global storage cap. The benchmark uses a temporary database, 10 warm-ups and 320 checked requests across eight clients. It reports throughput and p50/p95/p99 latency. Reproduce locally before citing any numbers.

## Browser and Cloudflare edition

The existing Worker deployment is separate. It does not host the Node process, SQLite file or Docker containers. The following sections describe that edition.

## Try it

Enqueue a prime-count job. Click Claim & drop, open a second worker, wait for the lease and backoff, then click Run one. A count up to 10,000 should return 1,229. Repeat three drops on another job to try Retry.

## Run the web edition locally

Use Node.js 24.12 or newer and a current browser. From the directory containing package.json, run the following commands in Windows PowerShell. The first Wrangler run downloads its CLI from npm.

```powershell
npm.cmd test
npm.cmd run dev
```

Open the localhost URL printed in the terminal. Stop with Ctrl+C. For a static-only preview use `py -m http.server 8080 --directory public` and open http://localhost:8080/ instead. Use a separate port for each project when previewing multiple sites. Avoid opening the HTML file directly.

## How it works

A Durable Object per room serializes claims. Cancellation invalidates active leases. Reusing an idempotency key with changed parameters is rejected. A monotonic token fences out late results. Each worker computes a bounded prime count. The coordinator verifies the result and rejects expired tokens. Lease duration is eight seconds. Expiry checks happen on requests. Backoff doubles after each expiry. Local mode uses Web Locks instead.

## Deploy

Use Cloudflare Workers Free. Review the unique service name in wrangler.toml before deploying. Sign in with `npx.cmd wrangler@4 login`, verify your account with `npx.cmd wrangler@4 whoami`, then run `npm.cmd run deploy`. Only deploy to an unused service name or this project's previous deployment.

Share the full room URL with another browser for a distributed demo. Use a fresh room per interview.

Copy the printed HTTPS URL to the GitHub About website field and add it above the Try it section after checking it on another device. Keep the same Worker name and account for updates. Pushing changes to GitHub alone does not refresh a CLI deployment.

## Boundaries

Workers are user-operated tabs. No unattended cron execution. At-least-once work can repeat. The queue holds up to 80 tasks per room. Anyone with the URL can operate it. There are no external side effects or user-supplied commands.

Free hosting has quotas. Monitor usage and retain the source archive. No external analytics or third-party application code is required at runtime.
