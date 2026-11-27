import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerMessageId: text("provider_message_id").notNull(),
  organisationId: text("organisation_id").notNull(),
  direction: text("direction").notNull(),
  from: text("from_number").notNull(),
  to: text("to_number").notNull(),
  body: text("body"),
  status: text("status").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
