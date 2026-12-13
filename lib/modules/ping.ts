import { S } from "../strings";
import type { BotModule } from "./types";

export const ping: BotModule = {
  name: "ping",
  description: "Check that Chale is awake.",
  usage: ".ping",
  examples: [".ping"],
  async handle(ctx) {
    await ctx.reply.text(S.pong);
  },
};
