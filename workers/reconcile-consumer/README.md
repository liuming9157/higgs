# Generation reconcile consumer (Cloudflare Queues)

Forwards Cloudflare Queues messages to the app's internal reconcile endpoint.
All database, provider and storage logic lives in the Next.js app.

## Setup

```bash
npx wrangler queues create generation-reconcile
npx wrangler queues create generation-reconcile-dlq

# Point APP_URL at the deployed app (use a DNS-only hostname; see below).
# Edit [vars] in wrangler.toml first.
npx wrangler secret put RECONCILE_SECRET
# Optional, when the app host is protected by Vercel Deployment Protection:
npx wrangler secret put VERCEL_BYPASS_SECRET

npx wrangler deploy
```

In the app deployment, enable the producer:

```bash
RECONCILE_QUEUE_DRIVER=cloudflare
CLOUDFLARE_ACCOUNT_ID=...
CLOUDFLARE_QUEUE_ID=...          # queue id, not the queue name
CLOUDFLARE_API_TOKEN=...         # Queues:Edit / Queues Write
RECONCILE_SECRET=...             # same value as the Worker secret
```

## Notes

- `max_retries=20` with the DLQ: exhausted messages land in
  `generation-reconcile-dlq` instead of disappearing.
- The endpoint call can take several minutes for synchronous image providers.
  If the app hostname is proxied through Cloudflare (orange cloud), the 100s
  origin timeout returns 524 and the message is retried. Use a DNS-only
  hostname for the origin, or keep the call under 100 seconds.
- `x-vercel-protection-bypass` is sent when `VERCEL_BYPASS_SECRET` is set.
