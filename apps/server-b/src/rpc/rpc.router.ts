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

    if (message.subject === Subjects.listMessages) {
    try {
      const input = message.json<{
        organisationId: string;
        phoneNumber?: string;
        first?: number;
        after?: string;
      }>();
      const data = await this.processing.listMessages(input);
      message.respond(JSON.stringify({ ok: true, data }));
    } catch (error) {
      this.logger.error(
        `list messages failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      message.respond(
        JSON.stringify({
          ok: false,
          error: { code: "LIST_FAILED", message: "failed to list messages" },
        }),
      );
    }
    return;
  }

  if (message.subject === Subjects.getMessage) {
    try {
      const input = message.json<{ organisationId: string; id: string }>();
      const data = await this.processing.getMessage(input.organisationId, input.id);
      message.respond(JSON.stringify({ ok: true, data }));
    } catch (error) {
      this.logger.error(
        `get message failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      message.respond(
        JSON.stringify({
          ok: false,
          error: { code: "GET_MESSAGE_FAILED", message: "failed to get message" },
        }),
      );
    }
    return;
  }

    if (message.subject === Subjects.listDeadLetters) {
    try {
      const input = message.json<{
        organisationId: string;
        first?: number;
        after?: string;
      }>();
      const data = await this.processing.listDeadLetters(input);
      message.respond(JSON.stringify({ ok: true, data }));
    } catch (error) {
      this.logger.error(
        `list dead letters failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      message.respond(
        JSON.stringify({
          ok: false,
          error: { code: "LIST_DEAD_LETTERS_FAILED", message: "failed to list dead letters" },
        }),
      );
    }
    return;
  }
  
    if (message.subject === Subjects.processWebhook) {
      const delaysMs = [1000, 2000];
      let recentError: unknown = null;
      let eventId = "unknown";
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const event = message.json<ProviderEvent>();
          await this.processing.process(event);
          message.respond(JSON.stringify({ ok: true }));
          return;
        }catch (error) {
          recentError = error;
          this.logger.error(
            `processing attempt ${attempt}/3 failed: ${error instanceof Error ? error.message : String(error)}`,
          );
          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, delaysMs[attempt - 1]));
          }
        }
      }
      try {
        const event = message.json<ProviderEvent>();
        await this.processing.recordDeadLetter(
          event,
          `Processing failed after 3 attempts: ${recentError instanceof Error ? recentError.message : String(recentError)}`,
        );
      } catch {
        // message.json() itself failed (e.g. truncated poison event) — nothing to record
      }

    message.respond(JSON.stringify({ ok: false, error: { code: "PROCESSING_FAILED", message: "processing failed after 3 attempts" }, }));
    }

    if (message.subject === Subjects.replayDeadLetter) {
      try {
        const input = message.json<{
          organisationId: string;
          eventId: string;
        }>();
        const data = await this.processing.replayDeadLetter(
          input.organisationId,
          input.eventId,
        );
        message.respond(JSON.stringify({ ok: true, data }));
      } catch (error) {
        this.logger.error(
          `replay dead letter failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        message.respond(
          JSON.stringify({
            ok: false,
            error: { code: "REPLAY_FAILED", message: "failed to replay dead letter" },
          }),
        );
      }
      return;
    }
  }
}
