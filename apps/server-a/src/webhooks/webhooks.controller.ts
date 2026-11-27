import { Body, Controller, Headers, HttpCode, Inject, Post, UnauthorizedException } from "@nestjs/common";
import type { NatsConnection } from "@nats-io/transport-node";
import { Subjects } from "@sms/contracts";
import { requestJson } from "@sms/nats";
import { NATS } from "../nats/nats.module";
import { SignatureVerifier } from "../security/signature.verifier";

@Controller("webhooks")
export class WebhooksController {
  constructor(
    private readonly verifier: SignatureVerifier,
    @Inject(NATS) private readonly connection: NatsConnection,
  ) {}

  @Post("sms")
  @HttpCode(200)
  async receive(@Headers("x-sim-signature") signature: string | undefined, @Body() body: unknown): Promise<unknown> {
    if (!this.verifier.verify(body, signature)) {
      throw new UnauthorizedException();
    }
    return requestJson(this.connection, Subjects.processWebhook, body);
  }
}
