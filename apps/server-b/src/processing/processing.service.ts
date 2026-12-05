import { Inject, Injectable, Logger } from "@nestjs/common";
import { eq, or, and, desc } from "drizzle-orm";
import { ProviderEvent } from "@sms/contracts";
import { config } from "../config";
import { DB, type Database } from "../db/db.module";
import { deadLetters, messages, messageStatusHistory, processedEvents } from "../db/schema";

const STATUS_RANK: Record<string, number> = {
  received: 0,
  queued: 1,
  sent: 2,
  delivered: 3,
  failed: 3,
  undelivered: 3,
};

@Injectable()
export class ProcessingService {
  private readonly logger = new Logger("processing");

  constructor(@Inject(DB) private readonly db: Database) {}

  private findOrganisation(clinicNumber: string): string | undefined {
    for (const [organisationId, numbers] of config.organisationNumbers) {
      if (numbers.includes(clinicNumber)) {
        return organisationId;
      }
    }
    return undefined;
  }

  async recordDeadLetter(event: ProviderEvent, reason: string): Promise<void> {
    const eventId = (event as { eventId?: string }).eventId ?? null;
    if (eventId) {
      const existing = await this.db
        .select()
        .from(deadLetters)
        .where(eq(deadLetters.eventId, eventId));
      if (existing.length > 0) {
        return;
      }
    }
      let organisationId = "unknown";
      if (event.type === "message.received") {
        const clinicNumber = (event.data as any).to;
        for (const [org, numbers] of config.organisationNumbers) {
          if (numbers.includes(clinicNumber)) {
            organisationId = org;
            break;
          }
        }
      } else if (event.type === "message.queued") {
        const clinicNumber = (event.data as any).from;
        for (const [org, numbers] of config.organisationNumbers) {
          if (numbers.includes(clinicNumber)) {
            organisationId = org;
            break;
          }
        }
      } else if (event.type === "message.status") {
        const messageId = (event.data as any).messageId;
        const rows = await this.db
          .select()
          .from(messages)
          .where(eq(messages.providerMessageId, messageId));
        if (rows.length > 0) {
          organisationId = rows[0].organisationId;
        }
      }
    await this.db.insert(deadLetters).values({
    eventId,
    type: event.type,
    rawEvent: JSON.stringify(event),
    reason,
    organisationId,
    });
  }

  async process(event: ProviderEvent): Promise<void> {
      const parsed = ProviderEvent.safeParse(event);
      if (!parsed.success) {
        await this.recordDeadLetter(event, parsed.error.message);
        return;
      }
      const validEvent = parsed.data;

      const already = await this.db
        .select()
        .from(processedEvents)
        .where(eq(processedEvents.eventId, validEvent.eventId));
      if (already.length > 0) {
        return;
      }

      await this.processOnce(validEvent);

      await this.db.insert(processedEvents).values({
        eventId: validEvent.eventId,
        type: validEvent.type,
        occurredAt: new Date(validEvent.occurredAt),
      });
    }

    private async processOnce(validEvent: ProviderEvent): Promise<void> {

    if (validEvent.type === "message.received") {
      const organisationId = this.findOrganisation(validEvent.data.to) ?? "unknown";
      const existing = await this.db
        .select()
        .from(messages)
        .where(eq(messages.providerMessageId, validEvent.data.messageId));
      if (existing.length === 0) {
        await this.db.insert(messages).values({
          providerMessageId: validEvent.data.messageId,
          organisationId,
          direction: "inbound",
          from: validEvent.data.from,
          to: validEvent.data.to,
          body: validEvent.data.body,
          status: "received",
        });
      }
      return;
    }

    if (validEvent.type === "message.queued") {
      const organisationId = this.findOrganisation(validEvent.data.from) ?? "unknown";
      const existing = await this.db
        .select()
        .from(messages)
        .where(eq(messages.providerMessageId, validEvent.data.messageId));
      if (existing.length === 0) {
        await this.db.insert(messages).values({
          providerMessageId: validEvent.data.messageId,
          organisationId,
          direction: "outbound",
          from: validEvent.data.from,
          to: validEvent.data.to,
          body: validEvent.data.body,
          status: "queued",
        });
      } else {
        const currentRank = STATUS_RANK[existing[0].status] ?? 0;
        await this.db
          .update(messages)
          .set({
            organisationId,
            from: validEvent.data.from,
            to: validEvent.data.to,
            body: validEvent.data.body,
            status: currentRank > 1 ? existing[0].status : "queued",
            updatedAt: new Date(),
          })
          .where(eq(messages.providerMessageId, validEvent.data.messageId));
      }
      return;
    }


    const historyExists = await this.db
      .select()
      .from(messageStatusHistory)
      .where(eq(messageStatusHistory.eventId, validEvent.eventId));
    if (historyExists.length === 0) {
      await this.db.insert(messageStatusHistory).values({
        providerMessageId: validEvent.data.messageId,
        eventId: validEvent.eventId,
        status: validEvent.data.status,
        occurredAt: new Date(validEvent.occurredAt),
      });
    }

    const existing = await this.db
      .select()
      .from(messages)
      .where(eq(messages.providerMessageId, validEvent.data.messageId));
    const newRank = STATUS_RANK[validEvent.data.status] ?? 0;

    if (existing.length === 0) {
      await this.db.insert(messages).values({
        providerMessageId: validEvent.data.messageId,
        organisationId: "unknown",
        direction: "outbound",
        from: "",
        to: "",
        body: null,
        status: validEvent.data.status,
      });
      return;
    }

    const currentRank = STATUS_RANK[existing[0].status] ?? 0;
    if (newRank >= currentRank) {
      await this.db
        .update(messages)
        .set({ status: validEvent.data.status, updatedAt: new Date() })
        .where(eq(messages.providerMessageId, validEvent.data.messageId));
    }
  }

  async listMessages(input: {
  organisationId: string;
  phoneNumber?: string;
  first?: number;
  after?: string;
  }): Promise<{ items: any[]; nextCursor: string | null }> {
    const limit = Math.min(Math.max(input.first ?? 20, 1), 100);
    const offset = input.after ? Number.parseInt(input.after, 10) || 0 : 0;

    const rows = await this.db
      .select()
      .from(messages)
      .where(
        input.phoneNumber
          ? and(
              eq(messages.organisationId, input.organisationId),
              or(
                eq(messages.from, input.phoneNumber),
                eq(messages.to, input.phoneNumber),
              ),
            )
          : eq(messages.organisationId, input.organisationId),
      )
      .orderBy(desc(messages.updatedAt))
      .limit(limit + 1)
      .offset(offset);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    const items = [];
    for (const row of page) {
      const history = await this.db
        .select()
        .from(messageStatusHistory)
        .where(eq(messageStatusHistory.providerMessageId, row.providerMessageId))
        .orderBy(messageStatusHistory.occurredAt);
      items.push({
        id: row.id,
        providerMessageId: row.providerMessageId,
        direction: row.direction.toUpperCase(),
        from: row.from,
        to: row.to,
        body: row.body,
        status: row.status.toUpperCase(),
        statusHistory: history.map((h) => ({
          status: h.status.toUpperCase(),
          occurredAt: h.occurredAt.toISOString(),
        })),
        createdAt: row.updatedAt.toISOString(),
      });
    }

  return {
    items,
    nextCursor: hasMore ? String(offset + limit) : null,
    };
  }

  async getMessage(organisationId: string, id: string): Promise<any | null> {
    const rows = await this.db
      .select()
      .from(messages)
      .where(
        and(eq(messages.id, id), eq(messages.organisationId, organisationId)),
      );
    if (rows.length === 0) {
      return null;
    }
    const row = rows[0];
    const history = await this.db
      .select()
      .from(messageStatusHistory)
      .where(eq(messageStatusHistory.providerMessageId, row.providerMessageId))
      .orderBy(messageStatusHistory.occurredAt);
    return {
      id: row.id,
      providerMessageId: row.providerMessageId,
      direction: row.direction.toUpperCase(),
      from: row.from,
      to: row.to,
      body: row.body,
      status: row.status.toUpperCase(),
      statusHistory: history.map((h) => ({
        status: h.status.toUpperCase(),
        occurredAt: h.occurredAt.toISOString(),
      })),
      createdAt: row.updatedAt.toISOString(),
    };
  }

  async listDeadLetters(input: {
  organisationId: string;
  first?: number;
  after?: string;
  }): Promise<{ items: any[]; nextCursor: string | null }> {
    const limit = Math.min(Math.max(input.first ?? 20, 1), 100);
    const offset = input.after ? Number.parseInt(input.after, 10) || 0 : 0;

    const rows = await this.db
      .select()
      .from(deadLetters)
      .where(eq(deadLetters.organisationId, input.organisationId))
      .orderBy(desc(deadLetters.createdAt))
      .limit(limit + 1)
      .offset(offset);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    const items = page.map((row) => ({
      eventId: row.eventId ?? row.id,
      type: row.type ?? "unknown",
      attempts: row.reason.includes("after 3 attempts") ? 3 : 1,
      lastError: row.reason,
      failedAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      nextCursor: hasMore ? String(offset + limit) : null,
    };
  }

  async replayDeadLetter(organisationId: string, eventId: string): Promise<boolean> {
    const rows = await this.db
      .select()
      .from(deadLetters)
      .where(eq(deadLetters.eventId, eventId));

    if (rows.length === 0) {
      return false;
    }

    if (rows[0].organisationId !== organisationId) {
    return false;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rows[0].rawEvent);
    } catch {
      return false;
    }

    const result = ProviderEvent.safeParse(parsed);
    if (!result.success) {
      return false;
    }

    try {
      await this.process(result.data);
    } catch {
      return false;
    }

    await this.db.delete(deadLetters).where(eq(deadLetters.eventId, eventId));
    return true;
  }

}