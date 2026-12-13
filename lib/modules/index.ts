import { createHelp } from "./help";
import { ping } from "./ping";
import type { BotModule } from "./types";

// Explicit registry: serverless can't reliably scan folders at runtime.
// Add new modules to this array and they appear in .help automatically.
const base: BotModule[] = [ping];

export const modules: BotModule[] = [createHelp(() => modules), ...base];

export function findModule(name: string, registry: BotModule[] = modules): BotModule | undefined {
  const n = name.toLowerCase();
  return registry.find((m) => m.name === n || m.aliases?.includes(n));
}
