import { NotImplementedException } from "@nestjs/common";
import { Args, Mutation, Query, Resolver, Subscription } from "@nestjs/graphql";

@Resolver()
export class MessagesResolver {
  @Query("messages")
  messages(@Args("phoneNumber") _phoneNumber?: string): never {
    throw new NotImplementedException();
  }

  @Query("message")
  message(@Args("id") _id: string): never {
    throw new NotImplementedException();
  }

  @Query("deadLetters")
  deadLetters(): never {
    throw new NotImplementedException();
  }

  @Mutation("replayDeadLetter")
  replayDeadLetter(@Args("eventId") _eventId: string): never {
    throw new NotImplementedException();
  }

  @Subscription("messageStatusChanged")
  messageStatusChanged(): never {
    throw new NotImplementedException();
  }
}
