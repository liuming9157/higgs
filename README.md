# Higgs Studio

An AI image & video generation studio inspired by Higgsfield — built with **Next.js 16**, **Better Auth**, **Drizzle ORM**, **Stripe**, **Resend**, and a custom **infinite canvas** + **asset library**.

> This project is code-complete for the requested feature set. Per the brief, no automated tests were written or run.

## Features

- **Auth** — Google OAuth + email/password via [Better Auth](https://better-auth.com). Registration is confirmed with a **6-digit email verification code** and unverified accounts cannot sign in; verification codes and password-reset emails are delivered through [Resend](https://resend.com).
- **Payments** — Stripe Checkout (one-time credit packs + monthly subscriptions), webhook bookkeeping, billing portal, and receipts by email.
- **i18n** — English + 中文, defaults to **English**. Auto-detects the browser language on first visit (any `zh-*` → Chinese, otherwise English), then remembers an explicit choice in a cookie.
- **AI models**
  - Video: **SeeDance 2.5**, **Magi-2**, **Minimax H3**, **Agnes Video 2.5**, **HappyWan Video**
  - Image: **Seedream**, **NanoBanana**, **GPT Image 2**, **Agnes Image 2.5**, **HappyWan Image**
  - The provider layer is pluggable. While third-party keys are placeholders, `AI_MOCK_MODE=true` simulates real generation locally (deterministic artwork + sample videos) so the whole product is usable end-to-end.
- **Studio** — prompt box with reference-image / reference-video uploads (multiple each; videos are video-only) and a model picker button. Model display names are configurable via `NEXT_PUBLIC_*_NAME` env vars.
- **Storage** — uploads and generated media can be saved to **local disk**, **AWS S3**, **Alibaba Cloud OSS**, or **Vercel Blob**. The backend is chosen by the deployment environment (`STORAGE_DRIVER`), not by end users.
- **Infinite canvas** — pan/zoom board with image, video, text and prompt nodes, auto-save, fit-to-content, and one-click “add from assets”.
- **Asset management** — searchable/favoritable library of every generation and upload, with preview, download, delete and send-to-canvas.
- **Credits** — atomic credit accounting, per-model pricing, generation polling, automatic refunds on failure.

## Tech stack

| Concern        | Choice                                   |
| -------------- | ---------------------------------------- |
| Framework      | Next.js 16 (App Router, Cache Components)|
| Auth           | Better Auth (Drizzle adapter)            |
| Database       | PostgreSQL + Drizzle ORM                 |
| Payments       | Stripe                                   |
| Email          | Resend                                   |
| Styling        | Tailwind CSS v4                          |
| Icons          | lucide-react                             |

## Getting started

### 1. Install

```bash
pnpm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in real values when you have them. Every third-party key ships as a placeholder; the app runs without them thanks to mock mode.

```bash
cp .env.example .env
```

Key variables:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | Product/brand name shown in the UI, emails and SEO metadata (single place to rebrand) |
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` / `BETTER_AUTH_URL` | Better Auth signing secret + base URL |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth (redirect: `${BETTER_AUTH_URL}/api/auth/callback/google`) |
| `RESEND_API_KEY` / `EMAIL_FROM` | Transactional email |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe |
| `STRIPE_PRICE_*` | Stripe price IDs for packs & plans |
| `VOLCENGINE_API_KEY`, `MAGI_API_KEY`, `MINIMAX_API_KEY`, `NANOBANANA_API_KEY`, `OPENAI_API_KEY` | AI providers |
| `AGNES_API_KEY` / `AGNES_BASE_URL` / `AGNES_IMAGE_MODEL_ID` / `AGNES_VIDEO_MODEL_ID` | Agnes AI image + video provider |
| `HAPPYWAN_API_KEY` (or `DASHSCOPE_API_KEY`) / `HAPPYWAN_BASE_URL` / `HAPPYWAN_IMAGE_MODEL_ID` / `HAPPYWAN_VIDEO_MODEL_ID` | HappyWan image + video via Alibaba Cloud DashScope (falls back to `DASHSCOPE_*`) |
| `NEXT_PUBLIC_*_NAME` | Optional model display-name overrides for the Studio picker |
| `STORAGE_DRIVER` | Default media backend: `local` \| `s3` \| `oss` \| `vercel` |
| `S3_*`, `OSS_*`, `BLOB_READ_WRITE_TOKEN` | Credentials for the cloud storage backends |
| `AI_MOCK_MODE` | `true` = simulate generation without provider keys |

### 3. Start Postgres

```bash
docker compose up -d
```

(or point `DATABASE_URL` at any Postgres instance)

### 4. Create the schema

```bash
pnpm db:push        # quick sync for development
# or, using the generated SQL migration:
pnpm db:migrate
```

### 5. Run

```bash
pnpm dev
```

Open http://localhost:3000.

## Project structure

```
app/
  (app)/                # authenticated workspace (AppShell + client-side session guard)
    dashboard/          # overview + recent generations
    studio/             # generation studio (video/image)
    canvas/             # infinite canvas list + [id] editor
    assets/             # asset library
    billing/            # credits, plans, history, success
  api/
    auth/[...all]/      # Better Auth handler
    generate/           # create a generation (credits + provider submit)
    generations/[id]/   # poll a generation, persist the resulting asset
    assets[/[id]]/      # list / favorite / delete
    canvases[/[id]]/    # CRUD for canvas documents
    upload/             # multipart upload -> /public/uploads
    me/                 # profile + credit balance + stats
    transactions/       # payment history
    stripe/             # checkout, webhook, portal
  login|signup|forgot-password|reset-password|verify-email
  pricing/              # public pricing page
lib/
  auth.ts / auth-client.ts
  db/ (schema.ts, index.ts)
  billing/plans.ts
  providers/ (mock.ts, real.ts, index.ts, types.ts)
  i18n/ (config.ts, dictionaries.ts, provider.tsx)
  canvas.ts, credits.ts, models.ts, stripe.ts, email.ts, env.ts
components/
  app/ marketing/ studio/ canvas/ assets/ auth/ ui/ i18n/
```

## AI provider layer

`lib/providers/index.ts` picks a provider per model and respects `AI_MOCK_MODE`:

- **Mock mode** (`AI_MOCK_MODE=true`, default) — generates deterministic SVG artwork locally and returns sample video URLs. Jobs are encoded with a readiness timestamp so polling works statelessly.
- **Live mode** — `lib/providers/real.ts` contains adapters for Volcengine/Ark (SeeDance + Seedream), Sand AI (Magi), MiniMax, Google (NanoBanana), OpenAI (GPT Image), Agnes AI (image + video) and Alibaba Cloud DashScope (HappyWan image + video). Fill in each provider's `*_BASE_URL`, `*_MODEL_ID` and API key. Request/response shapes are best-effort and may need adjustment to your exact provisioned contract.

Generation flow: `POST /api/generate` deducts credits and submits a job → the client polls `GET /api/generations/[id]` → on success an `assets` row is created and the generation is linked to it; on failure the credits are refunded.

Reference media: the Studio uploads references through `POST /api/upload`, then sends `referenceImages` / `referenceVideos` with the generation. Agnes AI receives them as `extra_body.image` (images) or `mode=reference` + `images` / `video_url` (video); other adapters pass them on a best-effort basis. Image generation never sends reference videos.

## Storage backends

`lib/storage.ts` writes every upload and generated file to the backend selected by `STORAGE_DRIVER`:

| `STORAGE_DRIVER` | Required env | Notes |
| --- | --- | --- |
| `local` (default) | — | Writes to `public/uploads` & `public/generated` |
| `s3` | `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, optional `S3_REGION` / `S3_ENDPOINT` / `S3_PUBLIC_BASE_URL` | Works with S3-compatible services via `S3_ENDPOINT` + `S3_FORCE_PATH_STYLE` |
| `oss` | `OSS_BUCKET`, `OSS_ACCESS_KEY_ID`, `OSS_ACCESS_KEY_SECRET`, optional `OSS_REGION` / `OSS_ENDPOINT` / `OSS_PUBLIC_BASE_URL` | Alibaba Cloud OSS |
| `vercel` | `BLOB_READ_WRITE_TOKEN`, optional `VERCEL_BLOB_PUBLIC_BASE_URL` | Vercel Blob |

The backend is configured entirely through environment variables at deploy time — there is no user-facing storage choice. Remote provider results are mirrored into the configured backend when it is not `local` (or when `STORAGE_MIRROR_GENERATED=true`).

## Stripe setup

1. Create three one-time **Prices** (credit packs) and two recurring **Prices** (plans) in Stripe and put their IDs in `.env`.
2. Forward webhooks locally:

   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

   Put the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`.

Handled events: `checkout.session.completed`, `invoice.paid` (renewals), `customer.subscription.deleted`.

When Stripe keys are placeholders, checkout runs in a **development simulation**: credits are added locally and no network call is made.

## SEO & GEO

The public site ships with search- and answer-engine optimization out of the box:

- **Metadata** — `app/layout.tsx` defines title templates, description, keywords, canonical base, Open Graph and Twitter cards; `app/pricing/layout.tsx` and the marketing page add route-level metadata.
- **Structured data** — site-wide `Organization`, `WebSite` and `SoftwareApplication` JSON-LD plus `WebPage`/`FAQPage` on the home page and `FAQPage`/`Product` offers on the pricing page.
- **Crawling** — `app/robots.ts` allows the marketing site, blocks the authenticated app and auth flows, and explicitly welcomes major AI crawlers (GPTBot, ClaudeBot, PerplexityBot, …).
- **Discovery** — `app/sitemap.ts` lists the indexable routes; `app/manifest.ts` provides the web app manifest.
- **Social images** — `app/opengraph-image.tsx` and `app/twitter-image.tsx` generate 1200×630 previews with `next/og`.
- **LLM discovery** — `app/llms.txt/route.ts` serves a machine-readable product summary and model catalogue at `/llms.txt`.

## Notes

- Uploaded and generated media is written through `lib/storage.ts` (local by default) and can instead go to S3, Alibaba Cloud OSS or Vercel Blob via `STORAGE_DRIVER`.
- Reading the session happens in API routes and a client-side guard, so pages stay renderable under Cache Components without extra `Suspense` plumbing.
- Email verification uses 6-digit codes via the Better Auth `emailOTP` plugin (`requireEmailVerification: true`), so unverified accounts cannot sign in. Codes expire in 10 minutes and are stored hashed.
