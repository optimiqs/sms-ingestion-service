function parseMap(value: string | undefined): Map<string, string[]> {
  const map = new Map<string, string[]>();

  for (const entry of (value ?? "").split(";").filter(Boolean)) {
    const [organisation, list] = entry.split(":");
    map.set(organisation, (list ?? "").split(","));
  }

  return map;
}

export const config = {
  databaseUrl: process.env.INGEST_DATABASE_URL ?? "postgres://ingest:ingest@localhost:5433/ingest",
  natsUrl: process.env.NATS_URL ?? "nats://localhost:4222",
  organisationNumbers: parseMap(process.env.ORG_NUMBERS),
};