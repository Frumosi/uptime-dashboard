# Website Starter Kit (Next.js)

A ready-to-use website with **frontend and backend plugins** built in.
**Live demo:** https://website-starter-kit-henna.vercel.app

Copy this folder for every new site, change `src/site.config.ts`, and deploy.

## What's inside

| Plugin | Type | What it does | Where |
|---|---|---|---|
| **UI** | Frontend | Navbar, Footer, Hero, Section, Card, Grid, Button | `src/plugins/ui` |
| **Contact form** | Frontend | Form with error messages and a hidden anti-spam trap | `src/plugins/contact-form` |
| **SEO** | Frontend | Page titles, social previews, Google structured data, sitemap, robots.txt | `src/plugins/seo` |
| **Analytics** | Frontend | Google Analytics 4 or Plausible, switched on by one setting | `src/plugins/analytics` |
| **API** | Backend | Helpers for API routes: input checking, error replies, rate limiting | `src/plugins/api` |
| **Database** | Backend | Saves data. Works with no setup (memory), or Postgres when you add `DATABASE_URL` | `src/plugins/database` |
| **Auth** | Backend | Password-protected `/admin` area with secure login cookies | `src/plugins/auth`, `src/proxy.ts` |
| **Email** | Backend | Sends you an email for each contact message (via Resend) | `src/plugins/email` |

Example pages that use them: `/` (home), `/contact`, `/login`, `/admin` (read messages), `/api/health`.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
cp .env.example .env.local   # then open .env.local and fill in what you want
npm run dev
```

Open http://localhost:3000. Nothing in `.env.local` is required to start; each plugin explains what it does without its setting.

## Make it your own

1. **Name, description, menu links:** edit `src/site.config.ts`.
2. **Colours:** change `--brand` at the top of `src/app/globals.css`.
3. **Turn a plugin off:** set it to `false` under `plugins` in `src/site.config.ts`.
4. **Add a page:** create `src/app/about/page.tsx`:

```tsx
import { buildMetadata } from "@/plugins/seo";
import { Card, Grid, Section } from "@/plugins/ui";

export const metadata = buildMetadata({ title: "About", path: "/about" });

export default function About() {
  return (
    <Section>
      <h1>About us</h1>
      <Grid>
        <Card title="Our story">Started in 2026…</Card>
      </Grid>
    </Section>
  );
}
```

Then add `"/about"` to `publicRoutes` in `src/plugins/seo/index.tsx` (for the sitemap) and to `nav` in `site.config.ts` (for the menu).

## Settings (`.env.local`, and in Vercel/Netlify project settings)

| Setting | Needed for | How to get it |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | SEO, sitemap | Your live address, e.g. `https://mysite.com` |
| `ADMIN_PASSWORD` | Admin login | Pick a long password |
| `AUTH_SECRET` | Admin login | Run `openssl rand -base64 32`, or type 32+ random characters |
| `DATABASE_URL` | Keeping messages permanently | Free Postgres from Neon (Vercel → Storage), Supabase, or Netlify DB |
| `RESEND_API_KEY`, `EMAIL_FROM`, `CONTACT_TO_EMAIL` | Email alerts | Free account at resend.com; verify your domain there |
| `NEXT_PUBLIC_GA_ID` *or* `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Analytics | Google Analytics or Plausible dashboard |

> Without `DATABASE_URL`, messages live in memory and disappear when the server restarts. On Vercel/Netlify that happens often, so add a database before going live.

## Deploy

**Vercel:** push this folder to a GitHub repo, then "Add New Project" on vercel.com and pick the repo. Add your settings under Project → Settings → Environment Variables.

**Netlify:** same idea: "Add new site" → "Import from Git". `netlify.toml` is already included. Add settings under Site configuration → Environment variables.

## Write your own plugin

A plugin is just a folder in `src/plugins/` that exports what pages need. Pattern:

1. `src/plugins/my-plugin/index.ts` exports functions or components.
2. Add an on/off switch in `site.config.ts` if it's optional.
3. Backend code goes in an API route: `src/app/api/my-plugin/route.ts` using `ok`, `fail`, `parseBody` from `@/plugins/api`.

Tip: components that use `useState` or browser events need `"use client"` at the top, and should import other UI pieces from their own file (e.g. `@/plugins/ui/Button`), not from `@/plugins/ui`.

## Built with

Next.js 16 (App Router, Cache Components), React 19, TypeScript, Zod, postgres.js. No paid services required.
