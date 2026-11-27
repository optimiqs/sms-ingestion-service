import { Global, Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { config } from "../config";
import * as schema from "./schema";

export const DB = Symbol("DB");
export const DB_POOL = Symbol("DB_POOL");

export type Database = NodePgDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    { provide: DB_POOL, useFactory: () => new Pool({ connectionString: config.databaseUrl }) },
    { provide: DB, inject: [DB_POOL], useFactory: (pool: Pool) => drizzle(pool, { schema }) },
  ],
  exports: [DB],
})
export class DbModule implements OnModuleDestroy {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
