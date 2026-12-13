import type { ButtonSpec, RowSpec } from "../whatsapp/client";

export interface Reply {
  text(body: string, opts?: { preview?: boolean }): Promise<void>;
  image(link: string, caption?: string): Promise<void>;
  buttons(body: string, buttons: ButtonSpec[]): Promise<void>;
  list(body: string, buttonLabel: string, rows: RowSpec[], header?: string): Promise<void>;
  ctaUrl(body: string, displayText: string, url: string): Promise<void>;
}

export interface Ctx {
  from: string;
  profileName?: string;
  messageId: string;
  type: string;
  text: string;
  command?: string;
  args: string[];
  links: string[]; // filled in Milestone 3
  replyTo?: string;
  reply: Reply;
}

export interface BotModule {
  name: string;
  aliases?: string[];
  description: string;
  usage: string;
  examples: string[];
  handle(ctx: Ctx): Promise<void>;
}
