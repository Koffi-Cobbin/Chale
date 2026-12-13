# Chale: Milestones

Chale is a WhatsApp assistant built on the official Cloud API and hosted on Vercel. Its headline feature is **link cards**: send it several links to the same post and get back one short link that WhatsApp shows as a single preview card.

Each milestone ends with a commit, passing `tsc --noEmit` and tests, and a list of `// TODO(verify)` items.

**Status key:** `[x]` done, `[ ]` not started.

---

## Ground rules (apply to every milestone)

- **Official WhatsApp Business Cloud API only.** No Baileys or unofficial libraries.
- **1:1 chat only.** No group features.
- **Serverless only.** No timers, long-running processes or local disk state. All state lives in Redis behind a `Store` interface, so Postgres can replace it later.
- **One outbound message per user action.** No acknowledgements, no multi-message replies. Read receipts and the typing indicator are fine because they are not messages.
- **No secrets in code.** Everything comes from environment variables, documented in `.env.example`.
- **Don't guess API details.** Anything unverified against Meta's docs gets a `// TODO(verify)` comment and is listed at the end of its milestone.
- **All user-facing text in `lib/strings.ts`.** Voice: warm, brief, plain.
- **Never log message bodies or raw phone numbers.**

---

## Milestone 1: Webhook, signature, dedupe, send helpers, `ping` / `help` — DONE

**Goal:** a deployed webhook that verifies Meta's requests, ignores duplicates, and answers `.ping` and `.help`.

- [x] Next.js (App Router) + TypeScript (strict) scaffold, Vitest, zod
- [x] `GET /api/webhook`: verification handshake using `WHATSAPP_VERIFY_TOKEN`
- [x] `POST /api/webhook`: reads the raw body, checks `X-Hub-Signature-256` (HMAC-SHA256, constant-time compare), returns 401 on failure, returns 200 immediately and processes in `after()`
- [x] Dedupe by message ID (Redis `SET NX`, 24h TTL)
- [x] Mark-as-read with typing indicator, sent only for non-duplicate messages
- [x] Send helpers: text (with `preview_url`), image, sticker, audio, reply buttons (max 3), list (max 10 rows), CTA URL
- [x] `Store` interface with Redis and in-memory implementations
- [x] `Ctx` normalization, command prefixes (`.`, `!`, `?`), explicit module registry
- [x] `ping` and `help` (list message built from the registry; `help <name>` shows usage and examples)
- [x] First-contact message (exactly one, in Chale's voice)
- [x] Status webhooks: log billing category and pricing type only
- [x] `scripts/simulate.mts`, `scripts/mock-graph.ts`, `scripts/e2e.mts`

**Tests:** signature verification, command parsing, first contact, duplicate delivery, `help` listing every module, unknown commands and unsupported types. End-to-end run against the real server with a mocked Graph API: 17 checks pass.

**Known limits**
- A new user's first message gets only the intro, so a first `.ping` isn't answered.
- `help` truncates at 10 rows. Section splitting comes when modules exceed that.
- Not yet tested against real Meta or Upstash.

**TODO(verify)**
1. `typing_indicator` field on the read-receipt call
2. Interactive limits: 3 buttons, 10 list rows, title and description lengths
3. `cta_url` message shape
4. Webhook message and status payload fields, including `pricing`
5. Dependency versions in `package.json`

---

## Milestone 2: Router, module registry, sessions — NOT STARTED

**Goal:** the plumbing the card flow depends on.

- [ ] `lib/store/sessions.ts`: `session:{waId}` with a 5-minute TTL
- [ ] Incrementing sequence number per appended item
- [ ] A generic "pending state" slot in the session (used for "Edit title" later)
- [ ] Router decides between a module, the card flow, and the pending-state handler
- [ ] Interactive reply IDs carry `action:sequence`, so stale button taps are ignored gracefully
- [ ] Extend `Store` as needed (expiry, list/set operations for the owner index)
- [ ] Decide the exact shape of the first-contact flow with commands (see open decisions)

**Tests:** session append and sequence ordering, TTL behavior with the memory store, router precedence, stale-action handling.

**Done when:** a message can be appended to a session, read back in order, and expire, with the router dispatching correctly between commands, links and pending state.

---

## Milestone 3: Card flow and storage — NOT STARTED

**Goal:** the core feature, end to end, minus the landing page.

**Flow**
1. The user sends one or more links, pasted or forwarded as a burst.
2. Each link is appended to the session with an incrementing sequence number.
3. **Debounce without timers:** in `after()`, sleep about 3 seconds, then check whether this message is still the latest sequence. Only that handler sends the prompt, so a batch produces one reply.
4. The prompt summarizes what was found (for example "Got YouTube, Instagram, TikTok · title: …") with buttons **Create card / Add more / Edit title**.
5. On confirm, save the card and reply once with plain text containing the short URL (`preview_url: true`).
6. **Edit title** takes the next text message as the title, then proceeds to create.

**Build**
- [ ] `lib/links/platforms.ts`: detect YouTube, Instagram, TikTok, X/Twitter, Facebook, Threads, Spotify, SoundCloud, LinkedIn, Reddit, Pinterest, Twitch, Telegram, plus a generic fallback
- [ ] `lib/links/normalize.ts`: strip tracking params (`utm_*`, `igsh`, `si`, `fbclid` and others), dedupe, expand known short domains (`youtu.be`, `vm.tiktok.com`) safely
- [ ] `lib/links/safeFetch.ts`: http(s) only; DNS resolved and checked against private, loopback and link-local ranges (IPv4 and IPv6, including mapped addresses) on every hop; max 3 redirects; 5s timeout; 1 MB body cap; strict content-type checks
- [ ] `lib/links/metadata.ts`: YouTube via oEmbed, others via Open Graph with a short timeout, falling back to the user-supplied title or the domain
- [ ] `lib/store/cards.ts`: card `{ id (7-char base62), title, thumbnailUrl, links[{platform,url}], ownerHash, createdAt, reports, disabled }`, collision check on write
- [ ] Owner hash is an HMAC of the WhatsApp number; the raw number is never stored
- [ ] Per-owner index (`owner:{hash}` → card IDs) for deletion
- [ ] Cap of 8 links per card; reject non-http(s) URLs; zod validation on all inputs
- [ ] `STOP` and `DELETE MY DATA`: delete the user's cards and sessions

**Tests:** URL normalization and platform detection, `safeFetch` blocking private IPs (including after redirects), the debounce and latest-sequence logic, the router with link messages.

**Acceptance**
- Pasting 3 links (or forwarding 3 messages) results in exactly one prompt, then exactly one reply containing a short link.
- A private-IP link is rejected without being fetched.

---

## Milestone 4: Landing page and OG image — NOT STARTED

**Goal:** the short link looks good in WhatsApp and works for recipients.

- [ ] `app/c/[id]/page.tsx`: server-rendered, with OG and Twitter tags and a "Watch/Open on …" button per platform with brand icons
- [ ] `app/c/[id]/opengraph-image.tsx`: 1200x630 preview with thumbnail and platform icon row, via `@vercel/og`
- [ ] Footer: "Made with Chale · Tidy your links with Chale", linking to `wa.me/<BOT_NUMBER>`
- [ ] Small "Report" link and `app/report/[id]/route.ts` abuse endpoint (increments `reports`)
- [ ] Disabled or missing cards show a neutral page
- [ ] Add `@vercel/og` dependency

**Tests:** page rendering for found, missing and disabled cards; report endpoint behavior.

**Acceptance**
- Sending a card link in WhatsApp shows one preview card (title, image).
- The landing page buttons open each platform.

---

## Milestone 5: Other modules — NOT STARTED

**Goal:** the small utilities.

- [ ] `weather <city>`: Open-Meteo geocoding plus forecast, no API key
- [ ] `define <word>`: a free dictionary API
- [ ] Both register in `lib/modules/index.ts` and appear in `help` automatically
- [ ] Short, plain replies; all text in `lib/strings.ts`
- [ ] Graceful failures (city not found, word not found, upstream down), one reply each
- [ ] Revisit the 10-row `help` limit and split into sections if needed

**Tests:** parsing and formatting with mocked upstream responses, error paths.

**Acceptance:** `help` lists every registered module automatically.

---

## Milestone 6: Rate limits, usage counter, admin, README — NOT STARTED

**Goal:** make it safe and affordable to run, and documented.

- [ ] Per-user rate limits in Redis (about 10 commands per minute, 20 cards per day)
- [ ] Blocklist in Redis, checked before handling
- [ ] Monthly outbound counter fed by status webhooks (billing category and pricing type)
- [ ] At `MONTHLY_SOFT_LIMIT` (default 900), alert the owner once and switch to minimal replies
- [ ] Owner-only `admin` module (identified by `OWNER_WA_ID`): `block`, `unblock`, `stats`, `disable-card`
- [ ] README: creating the Meta app and WhatsApp Business Account, the free test number and adding a recipient, creating a permanent system-user token, configuring the webhook URL and verify token, adding a payment method, Vercel env setup, local testing with a tunnel

**Tests:** rate-limit windows, blocklist, soft-limit switch and one-time alert, admin authorization.

**Acceptance (whole project)**
- Pasting 3 links (or forwarding 3 messages) gives exactly one prompt, then exactly one reply with a short link.
- That link shows one preview card in WhatsApp, and the landing page buttons open each platform.
- An invalid signature gets 401, and a duplicate delivery produces no second reply.
- A private-IP link is rejected without being fetched.
- `help` lists every registered module automatically.
- A new user receives exactly one first-contact message, in Chale's voice.
- No secrets in the repo, `tsc --noEmit` and tests pass, and it deploys on Vercel with the documented environment variables.

---

## Open decisions

1. **First contact vs. first command.** Today the intro replaces the reply to a new user's first message. Alternatives: answer the command and skip the intro, or fold the intro into the reply.
2. **After `DELETE MY DATA`.** Should the user be greeted again on their next message? The current plan says yes, which respects the deletion.
3. **Short-link domain.** A Vercel default domain or a custom short one. This affects how tidy the shared link looks.
4. **Display name.** Register `Chale` with Meta, falling back to "Chale by <brand>" if it's rejected as too generic.

---

## Later phases (out of scope for the first build)

Translate, OCR on incoming images, sticker maker, TTS voice notes, lyrics and search commands.

**Dropped on purpose:** group-admin commands (not possible via the API), pirated-books and video-downloader modules.

---

## Cost notes

- Service replies are charged per message after 1,000 free per business phone number per month (check Meta's current pricing page). A payment method must be on file or delivery stops after the free tier.
- Messages from users to the bot are never charged.
- This is why every action is designed around a single outbound message.
