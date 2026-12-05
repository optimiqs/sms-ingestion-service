export const Subjects = {
  processWebhook: "sms.rpc.webhook.process",
  listMessages: "sms.rpc.message.list",
  getMessage: "sms.rpc.message.get",
  listDeadLetters: "sms.rpc.deadletters.list",
  replayDeadLetter: "sms.rpc.deadletter.replay",
  health: "sms.rpc.health",
} as const;

export type Subject = (typeof Subjects)[keyof typeof Subjects];
