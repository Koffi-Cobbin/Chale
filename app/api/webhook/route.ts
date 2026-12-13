import { after } from "next/server";
import { env } from "../../../lib/env";
import { handleMessage } from "../../../lib/router";
import { getStore } from "../../../lib/store";
import * as wa from "../../../lib/whatsapp/client";
import { verifySignature } from "../../../lib/whatsapp/signature";
import { webhookSchema } from "../../../lib/whatsapp/types";
import { S } from "../../../lib/strings";
import type { Reply } from "../../../lib/modules/types";

export const runtime = "nodejs";
export const maxDuration = 30;

function makeReply(to: string): Reply {
  return {
    text: (body, opts) => wa.sendText(to, body, opts?.preview),
    image: (link, caption) => wa.sendImage(to, link, caption),
    buttons: (body, buttons) => wa.sendButtons(to, body, buttons),
    list: (body, label, rows, header) => wa.sendList(to, body, label, rows, header),
    ctaUrl: (body, text, url) => wa.sendCtaUrl(to, body, text, url),
  };
}

// Meta's verification handshake.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === env().WHATSAPP_VERIFY_TOKEN) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text(); // raw body is required for the signature check
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), env().WHATSAPP_APP_SECRET)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let payload;
  try {
    payload = webhookSchema.parse(JSON.parse(raw));
  } catch {
    return new Response("OK", { status: 200 }); // don't make Meta retry junk
  }

  after(async () => {
    const store = getStore();
    for (const entry of payload.entry) {
      for (const change of entry.changes) {
        const v = change.value;

        // Status webhooks: only log billing info (feeds the usage counter in Milestone 6).
        for (const st of v.statuses ?? []) {
          if (st.pricing) {
            console.log("status", { status: st.status, category: st.pricing.category, type: st.pricing.type, billable: st.pricing.billable });
          }
        }

        for (const msg of v.messages ?? []) {
          const name = v.contacts?.find((c) => c.wa_id === msg.from)?.profile?.name;
          try {
            // Read receipt + typing indicator are not billable; sent only for non-duplicates.
            const result = await handleMessage(msg, name, {
              store,
              makeReply,
              onAccepted: () => wa.markReadTyping(msg.id),
            });
            console.log("handled", { result, type: msg.type });
          } catch (err) {
            console.error("handler_error", { type: msg.type, err: err instanceof Error ? err.message : "unknown" });
            await wa.sendText(msg.from, S.error).catch(() => undefined);
          }
        }
      }
    }
  });

  return new Response("OK", { status: 200 });
}
