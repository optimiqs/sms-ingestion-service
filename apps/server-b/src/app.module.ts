import { Module } from "@nestjs/common";
import { DbModule } from "./db/db.module";
import { ProcessingService } from "./processing/processing.service";
import { NatsModule } from "./rpc/nats.module";
import { RpcRouter } from "./rpc/rpc.router";

@Module({
  imports: [DbModule, NatsModule],
  providers: [ProcessingService, RpcRouter],
})
export class AppModule {}
