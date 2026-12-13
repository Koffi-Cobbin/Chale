import { sign } from "../lib/whatsapp/signature";
const SECRET = "e2e-app-secret", BASE = "http://localhost:3000/api/webhook", MOCK = "http://localhost:4010/sent";
let fails = 0;
const ok = (n: string, c: boolean, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); if (!c) fails++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sentList = async () => (await (await fetch(MOCK)).json()) as any[];
const clear = () => fetch(MOCK, { method: "DELETE" });
const payload = (from: string, id: string, body: string) => JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ value: {
  contacts: [{ wa_id: from, profile: { name: "T" } }],
  messages: [{ from, id, timestamp: "1", type: "text", text: { body } }] } }] }] });
const post = (raw: string, sig?: string) => fetch(BASE, { method: "POST", headers: { "content-type": "application/json", ...(sig ? { "x-hub-signature-256": sig } : {}) }, body: raw });
const msgs = async () => (await sentList()).filter((s) => !s.body.status);

// 1. verification handshake
let r = await fetch(`${BASE}?hub.mode=subscribe&hub.verify_token=e2e-verify&hub.challenge=12345`);
ok("GET handshake echoes challenge", r.status === 200 && (await r.text()) === "12345");
r = await fetch(`${BASE}?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1`);
ok("GET wrong token -> 403", r.status === 403);

// 2. signature
await clear();
let raw = payload("233200000001", "wamid.a1", ".ping");
ok("POST no signature -> 401", (await post(raw)).status === 401);
ok("POST bad signature -> 401", (await post(raw, sign(raw, "nope"))).status === 401);
await sleep(500);
ok("rejected requests sent nothing", (await sentList()).length === 0);

// 3. first contact = exactly one message, then ping
r = await post(raw, sign(raw, SECRET));
ok("valid POST -> 200", r.status === 200);
await sleep(1500);
let m = await msgs();
ok("new user gets exactly one message", m.length === 1, JSON.stringify(m.map((x) => x.body.text?.body?.slice(0, 20))));
ok("it is the first-contact text", String(m[0]?.body.text?.body).startsWith("Hi, I'm Chale"));
ok("read receipt + typing sent", (await sentList()).some((s) => s.body.status === "read" && s.body.typing_indicator));

// 4. duplicate delivery -> no second reply
const before = (await sentList()).length;
await post(raw, sign(raw, SECRET));
await sleep(1200);
ok("duplicate delivery produces nothing", (await sentList()).length === before);

// 5. ping
await clear();
raw = payload("233200000001", "wamid.a2", ".ping");
await post(raw, sign(raw, SECRET)); await sleep(1500);
m = await msgs();
ok("ping -> one pong", m.length === 1 && m[0].body.text.body === "Pong, chale.");

// 6. help list
await clear();
raw = payload("233200000001", "wamid.a3", "!help");
await post(raw, sign(raw, SECRET)); await sleep(1500);
m = await msgs();
const rows = m[0]?.body.interactive?.action?.sections?.[0]?.rows ?? [];
ok("help -> one list message", m.length === 1 && m[0].body.interactive?.type === "list");
ok("help lists help + ping", rows.map((x: any) => x.title).sort().join() === "help,ping", JSON.stringify(rows.map((x: any) => x.title)));

// 7. help ping + unknown + unsupported
await clear();
raw = payload("233200000001", "wamid.a4", "?help ping");
await post(raw, sign(raw, SECRET)); await sleep(1200);
ok("help ping shows usage", String((await msgs())[0]?.body.text?.body).includes("Usage: .ping"));
await clear();
raw = payload("233200000001", "wamid.a5", ".nope");
await post(raw, sign(raw, SECRET)); await sleep(1200);
ok("unknown command -> one reply", (await msgs()).length === 1);

// 8. auth header + endpoint path
const any = (await sentList())[0];
ok("calls Graph with bearer token", any?.auth === "Bearer e2e-token");
ok("uses configured version + phone id", any?.url === "/v23.0/PHONE123/messages", any?.url);

console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
