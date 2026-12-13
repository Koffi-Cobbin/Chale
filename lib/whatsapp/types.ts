import { z } from "zod";

// TODO(verify): payload shapes against Meta's "Webhooks > messages" reference.
const interactiveReply = z.object({
  type: z.enum(["button_reply", "list_reply"]),
  button_reply: z.object({ id: z.string(), title: z.string().optional() }).optional(),
  list_reply: z.object({ id: z.string(), title: z.string().optional() }).optional(),
});

export const incomingMessageSchema = z.object({
  from: z.string(),
  id: z.string(),
  timestamp: z.string().optional(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  interactive: interactiveReply.optional(),
  context: z.object({ id: z.string().optional() }).optional(),
});
export type IncomingMessage = z.infer<typeof incomingMessageSchema>;

const statusSchema = z.object({
  id: z.string(),
  status: z.string(),
  recipient_id: z.string().optional(),
  pricing: z
    .object({
      billable: z.boolean().optional(),
      pricing_model: z.string().optional(),
      category: z.string().optional(),
      type: z.string().optional(),
    })
    .passthrough()
    .optional(),
});
export type StatusUpdate = z.infer<typeof statusSchema>;

export const webhookSchema = z.object({
  object: z.string().optional(),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              value: z
                .object({
                  contacts: z
                    .array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string().optional() }).optional() }))
                    .optional(),
                  messages: z.array(incomingMessageSchema).optional(),
                  statuses: z.array(statusSchema).optional(),
                })
                .passthrough(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});
export type WebhookPayload = z.infer<typeof webhookSchema>;
