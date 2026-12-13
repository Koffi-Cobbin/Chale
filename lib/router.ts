import { hashWaId } from "./hash";
import { findModule, modules } from "./modules";
import type { BotModule, Ctx, Reply } from "./modules/types";
import type { Store } from "./store";
import { S } from "./strings";
import type { IncomingMessage } from "./whatsapp/types";

const PREFIXES = [".", "!", "?"];

export interface Deps {
  store: Store;
  makeReply: (to: string) => Reply;
  registry?: BotModule[];
  hash?: (waId: string) => string;
  /** Runs once the message is known to be new (e.g. mark as read + typing). */
  onAccepted?: () => Promise<void>;
}

/** Turn a raw WhatsApp message into a Ctx. Interactive replies with id "cmd:<text>" become typed commands. */
export function normalize(msg: IncomingMessage, profileName: string | undefined, reply: Reply): Ctx {
  let text = "";
  if (msg.type === "text") text = msg.text?.body ?? "";
  else if (msg.type === "interactive") {
    const id = msg.interactive?.button_reply?.id ?? msg.interactive?.list_reply?.id ?? "";
    if (id.startsWith("cmd:")) text = "." + id.slice(4);
  }
  text = text.trim();

  let command: string | undefined;
  let args: string[] = [];
  if (text && PREFIXES.includes(text[0]!)) {
    const [head, ...rest] = text.slice(1).trim().split(/\s+/);
    if (head) {
      command = head.toLowerCase();
      args = rest;
    }
  }

  return {
    from: msg.from,
    profileName,
    messageId: msg.id,
    type: msg.type,
    text,
    command,
    args,
    links: [],
    replyTo: msg.context?.id,
    reply,
  };
}

/**
 * Handle one incoming message: dedupe, first-contact, then route.
 * Returns what happened (useful for tests and logs). One outbound message per action.
 */
export async function handleMessage(
  msg: IncomingMessage,
  profileName: string | undefined,
  deps: Deps,
): Promise<"duplicate" | "first-contact" | "command" | "unknown-command" | "unsupported" | "fallback"> {
  const { store } = deps;
  const registry = deps.registry ?? modules;
  const hash = deps.hash ?? hashWaId;

  // Meta retries deliveries: skip anything we've already seen (24h).
  const fresh = await store.setIfAbsent(`dedupe:${msg.id}`, "1", 86400);
  if (!fresh) return "duplicate";
  await deps.onAccepted?.().catch(() => undefined);

  const reply = deps.makeReply(msg.from);
  const ctx = normalize(msg, profileName, reply);

  // New user gets exactly one first-contact message (in place of any other reply).
  const firstTime = await store.setIfAbsent(`seen:${hash(msg.from)}`, "1");
  if (firstTime) {
    await reply.text(S.firstContact);
    return "first-contact";
  }

  if (ctx.command) {
    const mod = findModule(ctx.command, registry);
    if (!mod) {
      await reply.text(S.unknownCommand(ctx.command));
      return "unknown-command";
    }
    await mod.handle(ctx);
    return "command";
  }

  if (msg.type !== "text" && msg.type !== "interactive") {
    await reply.text(S.unsupportedType);
    return "unsupported";
  }

  // Milestone 3 routes messages containing URLs to the card flow here.
  await reply.text(S.fallback);
  return "fallback";
}
