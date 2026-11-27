import { connect, type NatsConnection } from "@nats-io/transport-node";

export async function connectToNats(url: string, name: string): Promise<NatsConnection> {
  return connect({ servers: url, name });
}
