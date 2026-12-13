/**
 * Replay a fake WhatsApp webhook against a local server.
 * Usage: WHATSAPP_APP_SECRET=... npx tsx scripts/simulate.mts ".ping" [id] [from]
 * Sending the same id twice should produce only one reply (dedupe).
 */
import { sign } from "../lib/whatsapp/signature";

const text = process.argv[2] ?? ".ping";
const id = process.argv[3] ?? `wamid.sim.${Date.now()}`;
const from = process.argv[4] ?? "233200000000";
const secret = process.env.WHATSAPP_APP_SECRET ?? "dev-secret";
const url = process.env.WEBHOOK_URL ?? "http://localhost:3000/api/webhook";

const payload = {
  object: "whatsapp_business_account",
  entry: [{ changes: [{ value: {
    contacts: [{ wa_id: from, profile: { name: "Sim User" } }],
    messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text } }],
  } }] }],
};
const body = JSON.stringify(payload);

const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sign(body, secret) },
  body,
});
console.log(res.status, await res.text());
