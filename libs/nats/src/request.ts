import type { NatsConnection } from "@nats-io/transport-node";

export async function requestJson<T>(
  connection: NatsConnection,
  subject: string,
  payload: unknown,
): Promise<T> {
  const reply = await connection.request(subject, JSON.stringify(payload), { timeout: 60_000 });
  return reply.json<T>();
}
