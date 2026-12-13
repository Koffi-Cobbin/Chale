# Chale

A WhatsApp assistant for tidying up group chats. Message Chale several links to the same post and it replies with one short link, which WhatsApp shows as a single preview card. Built on the official WhatsApp Business Cloud API, deployed on Vercel, with Upstash Redis for storage.

**Status:** Milestone 1 of 6. Working now: webhook, signature check, dedupe, send helpers, `.ping`, `.help`. Link cards, the landing page and the other commands are not built yet. See `MILESTONES.md`.

> **About the setup steps below:** Meta changes its dashboard often, and I could not open Meta's docs while writing this. Menu names may differ slightly. Steps marked **(verify)** are the likeliest to have changed. Official docs: <https://developers.facebook.com/docs/whatsapp/cloud-api>

---

## 1. Prerequisites

- A Facebook account and a Meta developer account (<https://developers.facebook.com>)
- A Meta Business portfolio (Meta Business Suite). Needed for a permanent token and for going live.
- A Vercel account and a GitHub account
- Node.js 20 or newer

## 2. Create the Meta app and WhatsApp Business Account

1. Go to <https://developers.facebook.com/apps> and choose **Create App**.
2. Pick the use case for connecting with customers through WhatsApp (the app type is Business) **(verify)**, and attach your Meta Business portfolio.
3. In the app dashboard, add the **WhatsApp** product if it isn't already there.
4. Meta creates a WhatsApp Business Account (WABA) with a **free test number** for you.

## 3. Test number and adding a recipient

1. Open **WhatsApp > API Setup** **(verify)**.
2. Note the **Phone number ID** (this is `WHATSAPP_PHONE_NUMBER_ID`, not the phone number itself) and the **WhatsApp Business Account ID**.
3. Under "To", add your own phone number as an allowed recipient and confirm the code WhatsApp sends you. The test number can only message numbers on this list.
4. The page shows a **temporary access token**. It expires after about 24 hours, so use it only for a quick first test.

## 4. App secret

Open **App settings > Basic** and copy the **App secret** (`WHATSAPP_APP_SECRET`). Chale uses it to verify that webhook calls really come from Meta.

## 5. Permanent token (system user)

1. In Meta Business Settings, go to **Users > System users** and add a system user (Admin role) **(verify)**.
2. Assign assets: your app (full control) and your WhatsApp Business Account (full control).
3. **Generate token** for your app. Select the permissions `whatsapp_business_messaging` and `whatsapp_business_management`, and set it to never expire **(verify)**.
4. Copy the token into `WHATSAPP_TOKEN`. Treat it like a password. Anyone with it can send messages as your bot.

## 6. Redis (Upstash)

1. In your Vercel project, open **Storage** (Marketplace) and add **Upstash for Redis**. Pick a region near your functions.
2. Vercel adds connection variables to the project. Chale reads **`UPSTASH_REDIS_REST_URL`** and **`UPSTASH_REDIS_REST_TOKEN`**. If your integration names them differently (for example `KV_REST_API_URL` and `KV_REST_API_TOKEN`), add the two Upstash names with the same values.

## 7. Environment variables

Copy `.env.example` to `.env.local` for local use, and add the same variables in Vercel under **Settings > Environment Variables**.

| Variable | What it is |
|---|---|
| `BOT_NAME` | `Chale` |
| `WHATSAPP_TOKEN` | Permanent system-user token (step 5) |
| `WHATSAPP_PHONE_NUMBER_ID` | Phone number ID (step 3) |
| `WHATSAPP_VERIFY_TOKEN` | A random string you invent. You type the same one into Meta in step 9. |
| `WHATSAPP_APP_SECRET` | App secret (step 4) |
| `GRAPH_API_VERSION` | Graph API version, for example `v23.0`. Use the current one from Meta's docs. |
| `BOT_NUMBER` | The bot's WhatsApp number in international format without `+` (used for `wa.me` links later) |
| `OWNER_WA_ID` | Your own WhatsApp number, same format (admin commands, later) |
| `HASH_SECRET` | Random string, at least 16 characters. Used to hash phone numbers. |
| `BASE_URL` | Your deployed URL, for example `https://chale-bot.vercel.app` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | From step 6 |
| `MONTHLY_SOFT_LIMIT` | Default `900` (used from Milestone 6) |

Generate random values with `openssl rand -hex 32`. Never commit `.env.local`.

Local testing only (ignored in production): `STORE_DRIVER=memory` and `GRAPH_API_BASE=http://localhost:4010`.

## 8. Deploy to Vercel

1. Push the repo to GitHub.
2. In Vercel choose **Add New > Project**, import the repo, add the environment variables from step 7, and deploy.
3. Set `BASE_URL` to the production URL and redeploy if you changed it afterwards.
4. **Check Deployment Protection.** If Vercel's protection is on, it can block Meta's requests with a login page. Use your production domain and make sure `/api/webhook` is reachable without logging in **(verify)**.

## 9. Connect the webhook

1. In the Meta app, open **WhatsApp > Configuration** **(verify)**.
2. Set **Callback URL** to `https://<your-domain>/api/webhook` and **Verify token** to your `WHATSAPP_VERIFY_TOKEN`. Choose **Verify and save**.
3. Subscribe to the **messages** webhook field.

## 10. Try it

From the phone you added in step 3, message the test number `.ping`. The first message you ever send gets Chale's intro. After that, `.ping` answers "Pong, chale." and `.help` shows the command list.

If nothing happens, see Troubleshooting below.

## 11. Payment method and going live

- Messages **from users to the bot are never charged**. Replies are charged per message after the free monthly allowance (1,000 per business phone number as of this project's spec). Check Meta's current pricing page, since pricing changes.
- Add a payment method in WhatsApp Manager / Business Settings billing **(verify)**. Without one, delivery stops after the free allowance.
- To use your own number instead of the test number, add and verify a phone number on your WABA, and complete display-name approval. Register the name `Chale`. If Meta rejects it as too generic, use "Chale by <brand>". Business verification may be required **(verify)**.
- Then update `WHATSAPP_PHONE_NUMBER_ID` and `BOT_NUMBER`.

Chale is designed around **one outbound message per user action** to keep costs low.

---

## Local development

```bash
npm install
cp .env.example .env.local     # then fill it in
npm run dev
npm run typecheck && npm test
```

**Fully offline test (no Meta, no Redis):** set `STORE_DRIVER=memory` and `GRAPH_API_BASE=http://localhost:4010` in `.env.local`, plus placeholder values for the required variables. Then, in separate terminals:

```bash
npx tsx scripts/mock-graph.ts     # fake Graph API on :4010
npm run dev                       # the bot on :3000
npx tsx scripts/e2e.mts           # runs the end-to-end checks
```

For `e2e.mts` to pass, `.env.local` must use `WHATSAPP_TOKEN=e2e-token`, `WHATSAPP_PHONE_NUMBER_ID=PHONE123`, `WHATSAPP_VERIFY_TOKEN=e2e-verify`, `WHATSAPP_APP_SECRET=e2e-app-secret`.

**Send one fake message:** `npm run simulate -- ".ping"` (sends a correctly signed webhook to localhost; set `WHATSAPP_APP_SECRET` to match your `.env.local`).

**Testing with real WhatsApp from your machine:** expose port 3000 with a tunnel (for example `ngrok http 3000` or `cloudflared tunnel --url http://localhost:3000`), use the tunnel's HTTPS URL plus `/api/webhook` as the callback URL in step 9, and use real Upstash credentials (the memory store is for offline tests only).

## Commands

| Command | What it does |
|---|---|
| `.ping` | Check that Chale is awake |
| `.help` / `.help <name>` | List commands, or show usage and examples |

Prefixes `.`, `!` and `?` all work. More commands are planned (see `MILESTONES.md`).

## Troubleshooting

- **Webhook verification fails in Meta:** the verify token in Meta must match `WHATSAPP_VERIFY_TOKEN` exactly, and the deployment must have that variable set. Redeploy after changing env vars.
- **Meta calls arrive but return 401:** `WHATSAPP_APP_SECRET` is wrong, or belongs to a different app.
- **Verification can't reach the URL:** check Vercel Deployment Protection (step 8) and that the URL ends in `/api/webhook`.
- **No replies, and logs show a Graph error:** the token has expired (temporary tokens last about a day), the phone number ID is wrong, or your number isn't on the test recipient list.
- **Error mentioning Redis variables:** `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are missing (see step 6).
- **The same message answered twice:** shouldn't happen. Duplicates are skipped by message ID, so check that Redis is reachable.

## Privacy

Chale keeps only the cards you create, with no chat history. Your number is stored only as a hash. Message bodies and raw numbers are not logged. Reply `DELETE MY DATA` to remove your cards (deletion arrives with the card feature in Milestone 3).