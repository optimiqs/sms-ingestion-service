import { Global, Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import type { NatsConnection } from "@nats-io/transport-node";
import { connectToNats } from "@sms/nats";
import { config } from "../config";

export const NATS = Symbol("NATS");

@Global()
@Module({
  providers: [{ provide: NATS, useFactory: () => connectToNats(config.natsUrl, "server-b") }],
  exports: [NATS],
})
export class NatsModule implements OnModuleDestroy {
  constructor(@Inject(NATS) private readonly connection: NatsConnection) {}

  async onModuleDestroy(): Promise<void> {
    await this.connection.close();
  }
}
