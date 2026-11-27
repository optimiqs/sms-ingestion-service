function parseMap(value: string | undefined): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const entry of (value ?? "").split(";").filter(Boolean)) {
    const [organisation, list] = entry.split(":");
    map.set(organisation, (list ?? "").split(","));
  }
  return map;
}

export const config = {
  port: Number(process.env.SERVER_A_PORT ?? 3000),
  natsUrl: process.env.NATS_URL ?? "nats://localhost:4222",
  webhookSecret: process.env.WEBHOOK_SECRET ?? "dev-secret",
  organisationNumbers: parseMap(process.env.ORG_NUMBERS),
  organisationApiKeys: parseMap(process.env.ORG_API_KEYS),
};
