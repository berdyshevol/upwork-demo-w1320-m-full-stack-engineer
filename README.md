# vCISO Coverage Builder + AI Copy Control Plane

## Live demo

https://upwork-demo-w1320-m-full-stack-engi.vercel.app


A Next.js (App Router) demo with two parts:

1. **Coverage builder (`/`)**: three vCISO service tiers (Starter, Growth, Enterprise), five add-ons, and a sticky summary that shows the monthly or annual total (annual is 15% off). The selected tier, add-ons and billing period are kept in the URL, so a copied link reopens the same configuration.
2. **AI copy control plane (`/control-plane`)**: you type a copy change in plain English, for example "Rename the Growth tier to Scale and shorten its tagline". An LLM returns a **structured JSON patch** against the content model, never HTML. You review a before/after diff, click **Approve** to publish, and can **Roll back** to the previous version. A guardrail blocks any change to prices or other non-copy fields and shows a "Blocked by guardrail" notice. The server runs the guardrail again when you approve, so a forged request cannot change a price.

## How the AI step works

- **Your own key (BYOK).** In `/settings`, pick Anthropic, OpenAI or Google, paste a key and choose a model. The key is stored only in `localStorage.byok`. Calls go straight from the browser to the provider through the Vercel AI SDK. This is the fast path.
- **No key.** `/api/propose-edit` sends the request to the author's shared, queued endpoint (`DEMO_LLM_URL`, which is set at deploy time and never exposed to the client). The browser polls for up to 3 minutes and shows progress while it waits.
- **Shared endpoint not set, rate-limited, or failing.** You get a **seeded patch** that is clearly labeled as not AI-generated, so the flow always ends in a diff.

## Where state is stored

- Builder selections are in the URL.
- Approved copy versions are in an httpOnly cookie (up to 6 versions). Each visitor gets their own sandbox, and nothing is kept in server memory. Clearing cookies resets the copy to the seeded baseline.
- Prices live only in the seeded content model (`lib/content.ts`). The AI cannot change them.

## Run locally

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm build
pnpm exec playwright install chromium
pnpm test                # Playwright acceptance tests (LLM stubbed with the "mock" provider)
```

Set `DEMO_LLM_URL` only if you have a compatible shared job-queue endpoint. Without it, keyless edits use the seeded patch.

## Out of scope

Stripe billing, auth, Postgres, scheduling, email, and a shared multi-user audit log. Those belong to the full build, not this demo.
