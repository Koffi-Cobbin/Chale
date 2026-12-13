import { env } from "../env";

export interface ButtonSpec { id: string; title: string }
export interface RowSpec { id: string; title: string; description?: string }

async function graph(path: string, body: unknown): Promise<void> {
  const e = env();
  const res = await fetch(`${e.GRAPH_API_BASE}/${e.GRAPH_API_VERSION}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${e.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    // Log status only. Never log message bodies or phone numbers.
    console.error("graph_error", { path: path.split("/").pop(), status: res.status });
    throw new Error(`Graph API ${res.status}`);
  }
}

function send(to: string, payload: Record<string, unknown>) {
  return graph(`${env().WHATSAPP_PHONE_NUMBER_ID}/messages`, { messaging_product: "whatsapp", to, ...payload });
}

/** Mark as read AND show the typing indicator (neither is a billable message). */
// TODO(verify): typing_indicator field on the read-receipt call; it auto-dismisses after ~25s or on reply.
export function markReadTyping(messageId: string) {
  return graph(`${env().WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    status: "read",
    message_id: messageId,
    typing_indicator: { type: "text" },
  });
}

export const sendText = (to: string, body: string, preview = false) =>
  send(to, { type: "text", text: { body, preview_url: preview } });

export const sendImage = (to: string, link: string, caption?: string) =>
  send(to, { type: "image", image: { link, ...(caption ? { caption } : {}) } });

export const sendSticker = (to: string, link: string) => send(to, { type: "sticker", sticker: { link } });
export const sendAudio = (to: string, link: string) => send(to, { type: "audio", audio: { link } });

// TODO(verify): limits (3 buttons, title <= 20 chars, body <= 1024).
export function sendButtons(to: string, body: string, buttons: ButtonSpec[]) {
  if (buttons.length > 3) throw new Error("max 3 reply buttons");
  return send(to, {
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: body },
      action: { buttons: buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title.slice(0, 20) } })) },
    },
  });
}

// TODO(verify): limits (10 rows total, row title <= 24, description <= 72, button label <= 20).
export function sendList(to: string, body: string, buttonLabel: string, rows: RowSpec[], header?: string) {
  if (rows.length > 10) throw new Error("max 10 list rows");
  return send(to, {
    type: "interactive",
    interactive: {
      type: "list",
      ...(header ? { header: { type: "text", text: header } } : {}),
      body: { text: body },
      action: {
        button: buttonLabel.slice(0, 20),
        sections: [
          {
            title: header?.slice(0, 24) ?? "Commands",
            rows: rows.map((r) => ({
              id: r.id,
              title: r.title.slice(0, 24),
              ...(r.description ? { description: r.description.slice(0, 72) } : {}),
            })),
          },
        ],
      },
    },
  });
}

// TODO(verify): cta_url interactive shape (display_text, url).
export const sendCtaUrl = (to: string, body: string, displayText: string, url: string) =>
  send(to, {
    type: "interactive",
    interactive: {
      type: "cta_url",
      body: { text: body },
      action: { name: "cta_url", parameters: { display_text: displayText.slice(0, 20), url } },
    },
  });
