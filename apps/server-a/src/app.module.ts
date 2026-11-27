import { join } from "node:path";
import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { GraphQLModule } from "@nestjs/graphql";
import { MercuriusDriver, type MercuriusDriverConfig } from "@nestjs/mercurius";
import { MessagesResolver } from "./graphql/messages.resolver";
import { HealthController } from "./health/health.controller";
import { RequestLoggingInterceptor } from "./logging/request-logging.interceptor";
import { NatsModule } from "./nats/nats.module";
import { SignatureVerifier } from "./security/signature.verifier";
import { WebhooksController } from "./webhooks/webhooks.controller";

@Module({
  imports: [
    NatsModule,
    GraphQLModule.forRoot<MercuriusDriverConfig>({
      driver: MercuriusDriver,
      typePaths: [join(__dirname, "..", "schema.graphql")],
      graphiql: true,
      subscription: true,
    }),
  ],
  controllers: [HealthController, WebhooksController],
  providers: [
    SignatureVerifier,
    MessagesResolver,
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
  ],
})
export class AppModule {}
