/** ALL user-facing text lives here (tone + future translation in one place). */
export const S = {
  firstContact:
    "Hi, I'm Chale. Send me links to the same post and I'll tidy them into one card. Type .help to see what else I can do. I only keep the cards you create (no chat history). Reply DELETE MY DATA anytime to remove them.",
  helpHeader: "What Chale can do",
  helpListButton: "See commands",
  helpListBody: "Pick a command to see how it works.",
  helpUnknown: (name: string) => `I don't know "${name}". Type .help to see the list.`,
  helpDetail: (name: string, description: string, usage: string, examples: string[]) =>
    `${name}: ${description}\nUsage: ${usage}\n${examples.map((e) => `Example: ${e}`).join("\n")}`,
  pong: "Pong, chale.",
  unknownCommand: (cmd: string) => `I don't know ".${cmd}". Type .help to see what I can do.`,
  unsupportedType: "I can't read that kind of message yet. Send me a link or type .help.",
  fallback: "Send me links to the same post, or type .help.",
  error: "Something went wrong on my side. Please try again.",
} as const;
