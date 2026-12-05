import { Inject, NotImplementedException } from "@nestjs/common";
import { Args, Mutation, Query, Resolver, Subscription, Context } from "@nestjs/graphql";
import type { NatsConnection } from "@nats-io/transport-node";
import { Subjects } from "@sms/contracts";
import { requestJson } from "@sms/nats";
import { NATS } from "../nats/nats.module";
import { organisationFromContext } from "../security/org-auth";

@Resolver()
export class MessagesResolver {
  constructor(@Inject(NATS) private readonly connection: NatsConnection) {}

  @Query("messages")
  async messages(@Args("phoneNumber") _phoneNumber?: string,
    @Args("first") first?: number,
    @Args("after") after?: string,
    @Context() context?: any,
    ): Promise<{ items: any[]; nextCursor: string | null }> {
    const organisationId = organisationFromContext(context);
    const reply: any = await requestJson(this.connection, Subjects.listMessages, {
      organisationId,
      phoneNumber: _phoneNumber,
      first,
      after,
    });
    if (!reply.ok) {
      throw new Error("Failed to list messages");
    }
    return reply.data;
  }

  @Query("message")
  async message(
    @Args("id") _id: string,
    @Context() context?: any,
  ): Promise<any | null> {
    const organisationId = organisationFromContext(context);
    const reply: any = await requestJson(this.connection, Subjects.getMessage, {
      organisationId,
      id: _id,
    });
    if (!reply.ok) {
      throw new Error("Failed to get message");
    }
    return reply.data;
}

  @Query("deadLetters")
  async deadLetters(
  @Args("first") first?: number,
  @Args("after") after?: string,
  @Context() context?: any,
  ): Promise<{ items: any[]; nextCursor: string | null }> {
    const organisationId = organisationFromContext(context);
    const reply: any = await requestJson(this.connection, Subjects.listDeadLetters, {
      organisationId,
      first,
      after,
    });
    if (!reply.ok) {
      throw new Error("Failed to list dead letters");
    }
    return reply.data;
  }

  @Mutation("replayDeadLetter")
  async replayDeadLetter(
    @Args("eventId") eventId: string,
    @Context() context?: any,
  ): Promise<boolean> {
    const organisationId = organisationFromContext(context);
    const reply: any = await requestJson(this.connection, Subjects.replayDeadLetter, {
      organisationId,
      eventId,
    });
    if (!reply.ok) {
      throw new Error("Failed to replay dead letter");
    }
    return reply.data;
  }

  @Subscription("messageStatusChanged")
  messageStatusChanged(): never {
    throw new NotImplementedException();
  }
}
