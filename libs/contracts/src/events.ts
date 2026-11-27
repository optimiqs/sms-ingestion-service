import { z } from "zod";

export const DeliveryStatus = z.enum(["queued", "sent", "delivered", "failed", "undelivered"]);

export type DeliveryStatus = z.infer<typeof DeliveryStatus>;

export const MessageReceived = z.object({
  eventId: z.string(),
  type: z.literal("message.received"),
  occurredAt: z.string(),
  data: z.object({
    messageId: z.string(),
    from: z.string(),
    to: z.string(),
    body: z.string(),
  }),
});

export const MessageQueued = z.object({
  eventId: z.string(),
  type: z.literal("message.queued"),
  occurredAt: z.string(),
  data: z.object({
    messageId: z.string(),
    from: z.string(),
    to: z.string(),
    body: z.string(),
  }),
});

export const MessageStatus = z.object({
  eventId: z.string(),
  type: z.literal("message.status"),
  occurredAt: z.string(),
  data: z.object({
    messageId: z.string(),
    status: DeliveryStatus,
    errorCode: z.string().optional(),
  }),
});

export const ProviderEvent = z.discriminatedUnion("type", [MessageReceived, MessageQueued, MessageStatus]);

export type ProviderEvent = z.infer<typeof ProviderEvent>;
