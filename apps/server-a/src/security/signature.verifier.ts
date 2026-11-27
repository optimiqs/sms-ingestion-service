import { createHmac } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { config } from "../config";

@Injectable()
export class SignatureVerifier {
  verify(body: unknown, header: string | undefined): boolean {
    if (!header) {
      return false;
    }
    const parts = Object.fromEntries(header.split(",").map((part) => part.split("=")));
    const expected = createHmac("sha256", config.webhookSecret)
      .update(`${parts.t}.${JSON.stringify(body)}`)
      .digest("hex");
    return expected === parts.v1;
  }
}
