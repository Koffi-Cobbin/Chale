import { createHmac } from "node:crypto";
import { env } from "./env";

/** Never store raw WhatsApp numbers; key everything by this hash. */
export function hashWaId(waId: string): string {
  return createHmac("sha256", env().HASH_SECRET).update(waId).digest("hex").slice(0, 32);
}
