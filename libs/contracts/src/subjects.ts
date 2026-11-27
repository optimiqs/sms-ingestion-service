export const Subjects = {
  processWebhook: "sms.rpc.webhook.process",
  listMessages: "sms.rpc.message.list",
  health: "sms.rpc.health",
} as const;

export type Subject = (typeof Subjects)[keyof typeof Subjects];
