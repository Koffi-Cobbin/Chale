import { describe, expect, it } from "vitest";
import { handleMessage, normalize } from "../lib/router";
import { createHelp } from "../lib/modules/help";
import { ping } from "../lib/modules/ping";
import type { BotModule, Reply } from "../lib/modules/types";
import { createMemoryStore } from "../lib/store";
import { S } from "../lib/strings";
import type { IncomingMessage } from "../lib/whatsapp/types";

function recorder() {
  const sent: { kind: string; args: unknown[] }[] = [];
  const reply: Reply = {
    text: async (...a) => void sent.push({ kind: "text", args: a }),
    image: async (...a) => void sent.push({ kind: "image", args: a }),
    buttons: async (...a) => void sent.push({ kind: "buttons", args: a }),
    list: async (...a) => void sent.push({ kind: "list", args: a }),
    ctaUrl: async (...a) => void sent.push({ kind: "cta", args: a }),
  };
  return { sent, reply };
}

const msg = (id: string, body: string): IncomingMessage => ({ from: "233200000000", id, type: "text", text: { body } });

function setup(extra: BotModule[] = []) {
  const { sent, reply } = recorder();
  const registry: BotModule[] = [];
  registry.push(createHelp(() => registry), ping, ...extra);
  const store = createMemoryStore();
  const deps = { store, makeReply: () => reply, registry, hash: (s: string) => "h" + s };
  return { sent, deps };
}

describe("normalize", () => {
  const { reply } = recorder();
  it("parses all three prefixes", () => {
    for (const p of [".", "!", "?"]) {
      const c = normalize(msg("1", `${p}Help ping`), undefined, reply);
      expect(c.command).toBe("help");
      expect(c.args).toEqual(["ping"]);
    }
  });
  it("leaves plain text without a command", () => {
    expect(normalize(msg("1", "hello there"), undefined, reply).command).toBeUndefined();
  });
  it("turns cmd: list replies into commands", () => {
    const m: IncomingMessage = {
      from: "1", id: "2", type: "interactive",
      interactive: { type: "list_reply", list_reply: { id: "cmd:help ping" } },
    };
    const c = normalize(m, undefined, reply);
    expect(c.command).toBe("help");
    expect(c.args).toEqual(["ping"]);
  });
});

describe("handleMessage", () => {
  it("sends exactly one first-contact message to a new user, then routes normally", async () => {
    const { sent, deps } = setup();
    expect(await handleMessage(msg("a", ".ping"), undefined, deps)).toBe("first-contact");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.args[0]).toBe(S.firstContact);
    expect(await handleMessage(msg("b", ".ping"), undefined, deps)).toBe("command");
    expect(sent).toHaveLength(2);
    expect(sent[1]!.args[0]).toBe(S.pong);
  });

  it("produces no second reply for a duplicate delivery", async () => {
    const { sent, deps } = setup();
    await handleMessage(msg("a", "hi"), undefined, deps);
    const before = sent.length;
    expect(await handleMessage(msg("a", "hi"), undefined, deps)).toBe("duplicate");
    expect(sent).toHaveLength(before);
  });

  it("help lists every registered module automatically", async () => {
    const extra: BotModule = { name: "zebra", description: "z", usage: ".zebra", examples: [".zebra"], handle: async () => {} };
    const { sent, deps } = setup([extra]);
    await handleMessage(msg("a", "hi"), undefined, deps); // first contact
    await handleMessage(msg("b", ".help"), undefined, deps);
    const list = sent.at(-1)!;
    expect(list.kind).toBe("list");
    const rows = list.args[2] as { title: string }[];
    expect(rows.map((r) => r.title).sort()).toEqual(["help", "ping", "zebra"]);
  });

  it("help <name> shows usage and examples; unknown names are handled", async () => {
    const { sent, deps } = setup();
    await handleMessage(msg("a", "hi"), undefined, deps);
    await handleMessage(msg("b", ".help ping"), undefined, deps);
    expect(String(sent.at(-1)!.args[0])).toContain("Usage: .ping");
    await handleMessage(msg("c", ".help nope"), undefined, deps);
    expect(String(sent.at(-1)!.args[0])).toContain("nope");
  });

  it("replies once to unknown commands and unsupported types", async () => {
    const { sent, deps } = setup();
    await handleMessage(msg("a", "hi"), undefined, deps);
    expect(await handleMessage(msg("b", ".nope"), undefined, deps)).toBe("unknown-command");
    expect(await handleMessage({ from: "233200000000", id: "c", type: "image" }, undefined, deps)).toBe("unsupported");
    expect(sent).toHaveLength(3);
  });
});
