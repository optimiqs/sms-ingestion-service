import { Inject, Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import type { Msg, NatsConnection } from "@nats-io/transport-node";
import { type ProviderEvent, Subjects } from "@sms/contracts";
import { ProcessingService } from "../processing/processing.service";
import { NATS } from "./nats.module";

@Injectable()
export class RpcRouter implements OnApplicationBootstrap {
  private readonly logger = new Logger("rpc");

  constructor(
    @Inject(NATS) private readonly connection: NatsConnection,
    private readonly processing: ProcessingService,
  ) {}

  onApplicationBootstrap(): void {
    this.connection.subscribe("sms.rpc.>", {
      callback: (error, message) => {
        if (error) {
          this.logger.error(error.message);
          return;
        }
        void this.handle(message);
      },
    });
    this.logger.log("listening on sms.rpc.>");
  }

  private async handle(message: Msg): Promise<void> {
    if (message.subject === Subjects.health) {
      message.respond(JSON.stringify({ ok: true, data: { status: "ok" } }));
      return;
    }
    if (message.subject === Subjects.processWebhook) {
      const event = message.json<ProviderEvent>();
      this.logger.log(`processing ${JSON.stringify(event)}`);
      await this.processing.process(event);
      message.respond(JSON.stringify({ ok: true }));
      return;
    }
    message.respond(JSON.stringify({ ok: false, error: { code: "NOT_IMPLEMENTED", message: message.subject } }));
  }
}
