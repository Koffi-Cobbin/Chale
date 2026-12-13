import { z } from "zod";

const schema = z.object({
  BOT_NAME: z.string().default("Chale"),
  WHATSAPP_TOKEN: z.string().min(1),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1),
  WHATSAPP_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().min(1),
  GRAPH_API_VERSION: z.string().default("v23.0"),
  BOT_NUMBER: z.string().default(""),
  OWNER_WA_ID: z.string().default(""),
  HASH_SECRET: z.string().min(16),
  BASE_URL: z.string().url(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  /** "memory" is for local testing only and is ignored in production. */
  STORE_DRIVER: z.enum(["redis", "memory"]).default("redis"),
  /** Override only for local mocks. */
  GRAPH_API_BASE: z.string().url().default("https://graph.facebook.com"),
  MONTHLY_SOFT_LIMIT: z.coerce.number().int().positive().default(900),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Lazy so `next build` doesn't fail when env isn't set yet. */
export function env(): Env {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}
