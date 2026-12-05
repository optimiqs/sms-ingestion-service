import { UnauthorizedException } from "@nestjs/common";
import { config } from "../config";

export function findOrganisationByApiKey(apiKey: string | undefined): string | undefined {
  if (!apiKey) {
    return undefined;
  }
  for (const [organisationId, keys] of config.organisationApiKeys) {
    if (keys.includes(apiKey)) {
      return organisationId;
    }
  }
  return undefined;
}

export function organisationFromContext(context: any): string {
  const headers =
    context?.reply?.request?.headers ??
    context?.request?.headers ??
    context?.headers ??
    {};
  const apiKey = headers["x-api-key"];
  const organisationId = findOrganisationByApiKey(
    typeof apiKey === "string" ? apiKey : undefined,
  );
  if (!organisationId) {
    throw new UnauthorizedException("Invalid or missing API key");
  }
  return organisationId;
}