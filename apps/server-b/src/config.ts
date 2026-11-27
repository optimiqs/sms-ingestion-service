export const config = {
  databaseUrl: process.env.INGEST_DATABASE_URL ?? "postgres://ingest:ingest@localhost:5433/ingest",
  natsUrl: process.env.NATS_URL ?? "nats://localhost:4222",
};
