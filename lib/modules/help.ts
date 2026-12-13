import { S } from "../strings";
import type { BotModule } from "./types";

/** Built from the registry, so every registered module is listed automatically. */
export function createHelp(getModules: () => BotModule[]): BotModule {
  return {
    name: "help",
    aliases: ["menu", "commands"],
    description: "List what Chale can do.",
    usage: ".help  or  .help <name>",
    examples: [".help", ".help ping"],
    async handle(ctx) {
      const modules = getModules();
      const wanted = ctx.args[0]?.toLowerCase();
      if (wanted) {
        const m = modules.find((x) => x.name === wanted || x.aliases?.includes(wanted));
        if (!m) return ctx.reply.text(S.helpUnknown(wanted));
        return ctx.reply.text(S.helpDetail(m.name, m.description, m.usage, m.examples));
      }
      // WhatsApp lists allow max 10 rows. TODO(verify): split into sections if modules exceed this.
      const rows = modules.slice(0, 10).map((m) => ({
        id: `cmd:help ${m.name}`,
        title: m.name,
        description: m.description,
      }));
      await ctx.reply.list(S.helpListBody, S.helpListButton, rows, S.helpHeader);
    },
  };
}
