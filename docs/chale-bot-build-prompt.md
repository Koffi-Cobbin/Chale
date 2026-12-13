# Task: Build "Chale", a WhatsApp Cloud API assistant bot on Vercel

## Goal
Build **Chale**, a modular WhatsApp assistant using the **official WhatsApp Business Cloud API** (not Baileys or any unofficial library), hosted on **Vercel** (Next.js App Router, TypeScript). Repo name: `chale-bot`.

Chale is a general helper with a plugin-style command system and a few utilities. Its headline feature is **link cards**: the user gives it several links to the *same* post on different platforms (YouTube, Instagram, TikTok, X, Facebook, etc.) and gets back ONE smart link. WhatsApp renders that link as a single rich preview card, and the landing page behind it shows a button for each platform. This tidies group chats that get flooded with links.

## Background and constraints (important, don't violate)
- Chale lives in a **1:1 chat** with a dedicated business number. Users paste or forward links to it, get one short link back, and forward that link to their groups. Do NOT attempt group features (the Groups API only covers business-created groups of up to 8 members, requires an Official Business Account, and has no interactive messages).
- **Serverless only**: no long-running processes, no timers, no local disk state. Persist everything in Redis (Upstash via Vercel Marketplace). Put storage behind an interface so Postgres can replace it later.
- **Cost matters.** Since Oct 1, 2026, service replies are charged per message after 1,000 free per business phone number per month (a payment method must be on file or delivery stops after the free tier). Messages from users to the bot are never charged. Design for **one outbound message per user action**: no acknowledgements, no multi-message replies, no "typing…" text. Read receipts and the typing indicator are fine because they are not messages.
- **No secrets in code.** Everything via environment variables, with a `.env.example`.
- **Don't guess API details.** Verify request and response shapes against current Meta documentation (developers.facebook.com, WhatsApp Business Platform / Cloud API). If you can't verify something, add a `// TODO(verify)` comment and list it for me at the end of each milestone.

## Stack
Next.js (App Router) + TypeScript (strict), Vercel Functions (Fluid compute), `@vercel/og` for preview images, Upstash Redis, Vitest for tests, zod for validation. Use Next.js `after()` or `waitUntil` for work after the 200 response. Make the Graph API version configurable (`GRAPH_API_VERSION`).

## Project structure
```
app/
  api/webhook/route.ts            GET: verification handshake. POST: receive events
  c/[id]/page.tsx                 card landing page (OG tags + platform buttons)
  c/[id]/opengraph-image.tsx      1200x630 preview with thumbnail + platform icons
  report/[id]/route.ts            abuse report endpoint
lib/
  strings.ts                      ALL user-facing text (tone and later translation in one place)
  whatsapp/                       client.ts (send/read/typing/media), types.ts, signature.ts
  router.ts                       normalize message → Ctx → module or flow
  modules/                        index.ts (explicit registry), help.ts, ping.ts, card.ts,
                                  weather.ts, define.ts, admin.ts
  links/                          platforms.ts, normalize.ts, metadata.ts, safeFetch.ts
  store/                          index.ts (interface), redis.ts, sessions.ts, cards.ts,
                                  usage.ts, blocklist.ts
scripts/simulate.ts               send fake webhook payloads to localhost
tests/
```

## Persona and voice
The bot is called **Chale** (Ghanaian slang for "friend"). Voice: warm, brief, and plain.
- Replies are short: one or two lines plus the result. No walls of text.
- Light, friendly touches are fine (e.g. "Done, chale." or "Here you go."), but keep the language clear for non-native English speakers. No heavy slang or Pidgin by default.
- Keep all user-facing strings in `lib/strings.ts`.
- **First-contact message (one message only, to save cost):** "Hi, I'm Chale. Send me links to the same post and I'll tidy them into one card. Type .help to see what else I can do. I only keep the cards you create (no chat history). Reply DELETE MY DATA anytime to remove them."
- `help` header: "What Chale can do".
- Display name to register with Meta: `Chale` (keep "Chale by <brand>" as a fallback if the bare name is rejected as too generic).

## Webhook requirements
1. GET: answer Meta's verification handshake using `WHATSAPP_VERIFY_TOKEN`.
2. POST: read the **raw body**, verify `X-Hub-Signature-256` (HMAC-SHA256 with the app secret, constant-time compare), reject invalid signatures with 401.
3. Return 200 immediately. Process in `after()` / `waitUntil`.
4. **Dedupe** by message ID in Redis (Meta retries deliveries), TTL ~24h.
5. Ignore status webhooks except to log billing category and pricing type (feeds the usage counter).
6. Handle unsupported message types gracefully with one short reply.

## Message handling
- Normalize each incoming message into a `Ctx`: `{ from, profileName, messageId, type, text, command, args, links[], media?, replyTo?, reply helpers }`.
- Command prefixes: `.`, `!`, `?`. Plain messages containing URLs go to the card flow automatically.
- On every handled message: mark as read with the typing indicator, then send the reply.
- Send helpers: text (with `preview_url: true` when a link should unfurl), image, reply buttons (max 3), list message (max 10 rows), CTA URL button, sticker, audio.
- Module interface:
  ```ts
  interface BotModule {
    name: string;
    aliases?: string[];
    description: string;
    usage: string;
    examples: string[];
    handle(ctx: Ctx): Promise<void>;
  }
  ```
- Modules are registered explicitly in `lib/modules/index.ts` (serverless can't reliably scan folders at runtime).
- `help` is generated from the registry (list message). `help <name>` shows usage and examples.

## Card feature (core)

**Flow**
1. The user sends one or more links, either pasted or forwarded as a burst.
2. Append each link to `session:{waId}` (TTL 5 min) with an incrementing sequence number.
3. Debounce without timers: in `after()`, sleep ~3s, then check whether this message is still the latest sequence. Only that handler sends the single prompt, so a batch produces ONE reply.
4. Prompt: summary ("Got YouTube, Instagram, TikTok · title: …") with buttons **Create card / Add more / Edit title**.
5. On confirm, save the card and reply ONCE with plain text containing the short URL (`preview_url: true`), so WhatsApp unfurls it and the user can forward it.
6. **Edit title** takes the next text message as the title, then proceeds to create.

**Data:** `{ id (7-char base62), title, thumbnailUrl, links: [{platform, url}], ownerHash (HMAC of the WhatsApp number, never store the raw number), createdAt, reports, disabled }`.

**Links**
- Detect: YouTube, Instagram, TikTok, X/Twitter, Facebook, Threads, Spotify, SoundCloud, LinkedIn, Reddit, Pinterest, Twitch, Telegram, plus a generic fallback.
- Normalize: strip tracking params (`utm_*`, `igsh`, `si`, `fbclid`, etc.), dedupe, expand known short domains (`youtu.be`, `vm.tiktok.com`) safely.
- Metadata: YouTube via oEmbed. Others via Open Graph with a short timeout. If a platform blocks scraping, fall back to the user-supplied title or the domain.
- **SSRF protection in `safeFetch`:** http(s) only, resolve DNS and block private/loopback/link-local ranges (also after redirects), max 3 redirects, 5s timeout, 1 MB body cap, strict content-type checks.

**Landing page `/c/[id]`:** server-rendered and fast, with proper OG/Twitter tags and a "Watch/Open on …" button per platform with brand icons. Footer: "Made with Chale · Tidy your links with Chale", linking to `wa.me/<BOT_NUMBER>`. Include a small "Report" link. Disabled or missing cards show a neutral page. Preview image generated by `@vercel/og` (thumbnail + platform icon row).

## Other modules (MVP)
`ping`, `help`, `weather <city>` (Open-Meteo, no key), `define <word>` (a free dictionary API), and owner-only `admin` commands (`block`, `unblock`, `stats`, `disable-card`). The owner is identified by `OWNER_WA_ID`.

## Safety, abuse, privacy
- Rate limits per user (e.g. 10 commands/min, 20 cards/day) via Redis. Blocklist in Redis.
- Monthly outbound counter. When it passes `MONTHLY_SOFT_LIMIT` (default 900), alert the owner once and switch to minimal replies.
- Support `STOP` and `DELETE MY DATA`: delete the user's cards and sessions.
- Don't log message bodies or raw phone numbers. Validate all inputs with zod. Reject non-http(s) URLs and cap links per card at 8.

## Environment variables (.env.example)
`BOT_NAME` (Chale), `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `GRAPH_API_VERSION`, `BOT_NUMBER`, `OWNER_WA_ID`, `HASH_SECRET`, `BASE_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `MONTHLY_SOFT_LIMIT`.

## How to work
1. First reply with a short plan and any questions that block you. Don't ask about things you can reasonably decide.
2. Build in milestones, committing after each:
   1. webhook + signature + dedupe + send helpers + `ping` / `help`
   2. router + module registry + sessions
   3. card flow + storage
   4. landing page + OG image
   5. other modules
   6. rate limits, usage counter, admin
3. Write tests for: signature verification, URL normalization and platform detection, `safeFetch` blocking private IPs, the debounce/latest-sequence logic, and the router. Provide `scripts/simulate.ts` to replay sample payloads locally.
4. Write a README covering: creating the Meta app and WhatsApp Business Account, the free test number and adding a recipient, creating a permanent system-user token, configuring the webhook URL and verify token, adding a payment method, Vercel env setup, and local testing with a tunnel.

## Acceptance criteria
- Pasting 3 links (or forwarding 3 messages) results in exactly one prompt, then exactly one reply containing a short link.
- Sending that link in WhatsApp shows one preview card (title, image), and the landing page buttons open each platform.
- An invalid signature gets 401, and a duplicate delivery produces no second reply.
- A private-IP link is rejected without being fetched.
- `help` lists every registered module automatically.
- A new user receives exactly one first-contact message, in Chale's voice.
- No secrets in the repo, `tsc --noEmit` and tests pass, and it deploys on Vercel with the documented env vars.

## Later phases (out of scope for the first build)
Translate, OCR on incoming images, sticker maker, TTS voice notes, lyrics/search commands. Dropped on purpose: group-admin commands (not possible via the API), pirated-books and video-downloader modules.
