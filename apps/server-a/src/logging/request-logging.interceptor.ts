import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from "@nestjs/common";
import type { Observable } from "rxjs";

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger("http");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === "http") {
      const request = context.switchToHttp().getRequest<{ method: string; url: string; body?: unknown }>();
      this.logger.log(`${request.method} ${request.url} ${JSON.stringify(request.body ?? {})}`);
    }
    return next.handle();
  }
}
