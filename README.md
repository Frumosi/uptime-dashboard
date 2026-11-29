# Uptime Dashboard

[![CI](https://github.com/Frumosi/uptime-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/Frumosi/uptime-dashboard/actions/workflows/ci.yml)
[![Uptime check](https://github.com/Frumosi/uptime-dashboard/actions/workflows/uptime-check.yml/badge.svg)](https://github.com/Frumosi/uptime-dashboard/actions/workflows/uptime-check.yml)

A self-hosted website monitor and public status page. It checks my websites every 5 minutes, records uptime and response times, draws 90-day history and latency charts, and emails me when a site goes down and again when it recovers.

**Live status page:** https://uptime-dashboard-amber.vercel.app

Runs entirely on free tiers: Vercel (hosting), Neon (Postgres), Resend (email) and GitHub Actions (scheduler).

![Status page](docs/screenshots/status-page.png)

| Monitor detail (dark mode) | Phone |
|---|---|
| ![Monitor detail with response-time chart](docs/screenshots/monitor-detail-dark.png) | ![Status page on a phone](docs/screenshots/mobile.png) |

<sub>Screenshots use the built-in demo data (`DEMO_MODE=true`) so the 90-day history is filled in.</sub>

## Features

- **HTTP checks every 5 minutes**, with a timeout, redirect following, and one automatic retry so a single dropped packet doesn't page anyone.
- **Incident tracking**: an outage opens an incident; the first successful check closes it and records the downtime.
- **Email alerts** on state changes only (down → up, up → down), never repeated every 5 minutes.
- **Public status page** with an overall banner, per-site 90-day uptime bars and a recent-incidents feed.
- **Per-site detail page**: 24h/30d/90d uptime, average and p95 latency, an interactive response-time chart (24h, 7d, 30d) and the latest checks.
- **Admin area** (password login) to add and remove websites and trigger a check run on demand.
- **README badges** served as SVG from `/api/badge/<id>` and a JSON API at `/api/status`.
- **Security**: monitored URLs are validated against private and loopback ranges (SSRF protection), the cron endpoint uses a bearer secret compared in constant time, and admin sessions are HMAC-signed, HTTP-only cookies.
- **Data retention**: raw checks older than 90 days are pruned on each run to stay inside the free database limit.

## Architecture

```mermaid
flowchart LR
    GH["GitHub Actions<br/>schedule: */5 * * * *"] -- "POST /api/cron/check<br/>Bearer CRON_SECRET" --> API
    subgraph Vercel["Vercel (Next.js 16)"]
        API["Check runner"] --> Sites(("Monitored<br/>websites"))
        Pages["Status page<br/>Monitor pages<br/>Admin"]
    end
    API -- "results, incidents" --> DB[("Neon Postgres")]
    Pages --> DB
    API -- "down / recovered" --> Resend["Resend email"] --> Me(["My inbox"])
    Visitors(["Visitors"]) --> Pages
```

### Why GitHub Actions for scheduling?

Vercel's free Hobby plan only runs cron jobs **once a day**, which is far too slow for uptime monitoring. GitHub Actions is free and unlimited on public repositories, so [`.github/workflows/uptime-check.yml`](.github/workflows/uptime-check.yml) calls the app's protected `/api/cron/check` endpoint, and writes a results table to each run's summary.

GitHub's `schedule` trigger turned out to be best effort: on this new repo it didn't fire at all for the first couple of hours, and it's known to delay runs at busy times. So each workflow run is a **long-lived poller**: it calls the endpoint every 5 minutes for about 5h45m, then starts its own successor with `workflow_dispatch`. A `concurrency` group guarantees only one poller runs at a time, and the cron schedule stays as a safety net that restarts the chain if it ever breaks. Cancelling a run or disabling the workflow stops it. `vercel.json` keeps a daily Vercel Cron as a last-resort backup.

Trade-off: GitHub pauses scheduled workflows in repositories with no activity for 60 days, so the safety net needs an occasional commit. A paid setup would use a dedicated scheduler.

### How a check run works

1. The runner loads every monitor and checks them **in parallel** (`GET`, 10 s timeout, follow redirects). A 2xx or 3xx answer is "up".
2. A failed check is retried once after 2 seconds before it counts as down.
3. Each result is stored in `checks` (status code, response time, error).
4. If a site is down and has no open incident, an incident is opened and a **DOWN** email is sent. If it's up and has an open incident, the incident is closed and a **RECOVERED** email with the downtime is sent.
5. Checks older than 90 days are deleted.

### Data model

| Table | Purpose |
|---|---|
| `monitors` | Name and URL of each website |
| `checks` | One row per check: time, ok, HTTP status, response ms, error. Indexed on `(monitor_id, checked_at desc)` |
| `incidents` | Outage start, end and cause |

Daily uptime bars are aggregated in SQL (`group by` UTC day with `count(*) filter (where ok)`), so the status page never loads 90 days of raw rows.

## Tech stack

| Area | Choice |
|---|---|
| App | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript (strict) |
| Data | Postgres via `postgres.js` (Neon); in-memory store for local dev and tests |
| Charts | Hand-written SVG (no chart library), with hover tooltips and a mobile layout |
| Email | Resend HTTP API |
| Validation | Zod |
| Tests | Vitest (unit), Playwright (end-to-end, desktop and mobile) |
| CI/CD | GitHub Actions for lint, typecheck, tests and build; Vercel deploys every push to `main` |

## Testing and CI

```bash
npm test            # 68 unit tests: checker, retry, SSRF rules, stats, chart maths, alerts, store
npm run test:e2e    # 14 Playwright tests against a production build (desktop + Pixel 7)
npm run lint
npm run typecheck
```

The [CI workflow](.github/workflows/ci.yml) runs lint, typecheck, unit tests and a production build, then reuses that build for the Playwright suite. The check logic takes its dependencies (`fetch`, clock, sleep, store, notifier) as arguments, so outages, timeouts, retries and recoveries are all tested without touching the network.

## Run it locally

Requires Node.js 22+.

```bash
npm install
cp .env.example .env.local   # DEMO_MODE=true is already set
npm run dev
```

Open http://localhost:3000. With no database, data is kept in memory and `DEMO_MODE=true` fills it with 90 days of sample history. Log in at `/admin` with the `ADMIN_PASSWORD` from `.env.local`.

To trigger a check run by hand:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/check
```

## Deploy your own (all free)

1. **Vercel**: import this repo at [vercel.com/new](https://vercel.com/new).
2. **Database**: in the Vercel project, open **Storage → Create Database → Neon** (free) and connect it. This sets `DATABASE_URL`. Tables are created automatically.
3. **Environment variables** (Project → Settings → Environment Variables):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SITE_URL` | Your live URL, e.g. `https://my-status.vercel.app` (use the project's public `*.vercel.app` production domain) |
   | `ADMIN_PASSWORD` | A long password for `/admin` |
   | `AUTH_SECRET` | `openssl rand -base64 32` |
   | `CRON_SECRET` | `openssl rand -hex 32` |
   | `RESEND_API_KEY` | From [resend.com](https://resend.com) (free) |
   | `ALERT_EMAIL` | Where alerts go. Without a verified domain, Resend only delivers to your Resend account's email |
   | `EMAIL_FROM` | `Uptime Dashboard <onboarding@resend.dev>`, or an address on your verified domain |

4. **Scheduler**: in GitHub, **Settings → Secrets and variables → Actions**, add `APP_URL` (your live URL) and `CRON_SECRET` (same value as in Vercel). Then run the **Uptime check** workflow once from the Actions tab.
5. Redeploy, log in at `/admin` and add your websites.

## API

| Endpoint | Description |
|---|---|
| `GET /api/status` | JSON: overall status and each monitor's current state and 90-day uptime |
| `GET /api/badge/<id>` | SVG uptime badge. Add `?type=status` for an up/down badge |
| `POST /api/cron/check` | Runs all checks. Requires `Authorization: Bearer <CRON_SECRET>` |
| `GET /api/health` | Liveness check for the app itself |

## Project structure

```
src/
  app/                  pages and API routes
    page.tsx            public status page
    monitors/[id]/      per-site detail page
    admin/              add/remove monitors (server actions)
    api/cron/check/     the endpoint GitHub Actions calls
  components/           ResponseChart, UptimeBars, StatusPill, LocalTime
  lib/monitoring/       checker, runner, stats, chart maths, SSRF rules (pure, unit tested)
  plugins/              reusable pieces from my website starter kit: ui, auth, database, email, seo, api
tests/
  unit/                 Vitest
  e2e/                  Playwright
.github/workflows/      ci.yml, uptime-check.yml
```

Built on my [website starter kit](https://github.com/Frumosi/website-starter-kit).
