import { Inject, Injectable, NotImplementedException } from "@nestjs/common";
import type { ProviderEvent } from "@sms/contracts";
import { DB, type Database } from "../db/db.module";

@Injectable()
export class ProcessingService {
  constructor(@Inject(DB) private readonly db: Database) {}

  process(_event: ProviderEvent): Promise<void> {
    throw new NotImplementedException();
  }
}
