import { createHmac, timingSafeEqual } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { config } from "../config";

@Injectable()
export class SignatureVerifier {
  verify(rawBody: Buffer | undefined, header: string | undefined): boolean {
    if (!rawBody || !header) {
      return false;
    }
    const parts = Object.fromEntries(header.split(",").map((part) => part.split("=")));
    const timestamp = Number(parts.t);
    if (!parts.t || !parts.v1 || !Number.isFinite(timestamp)) {
      return false;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSeconds - timestamp) > 300) {
      return false;
    }

    const expected = createHmac("sha256", config.webhookSecret)
      .update(`${timestamp}.`).update(rawBody)
      .digest();

      let received: Buffer;
    try {
      received = Buffer.from(parts.v1, "hex");
    } catch {
      return false;
    }
    if (received.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(expected, received);
  }
}
