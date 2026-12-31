# Distributed Task Scheduler

A distributed task queue demo with browser workers, delayed jobs, priority, expiring leases and dead-letter recovery.

[Source on GitHub](https://github.com/divyansh-dev930/distributed-task-scheduler)

![Distributed Task Scheduler interface](docs/preview.png)

## Try it

Enqueue a prime-count job. Click Claim & drop, open a second worker, wait for the lease and backoff, then click Run one. A count up to 10,000 should return 1,229. Repeat three drops on another job to try Retry.

## Run locally

Use Node.js 24 LTS and a current browser. From the directory containing package.json, run the following commands in Windows PowerShell. The first Wrangler run downloads its CLI from npm.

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
