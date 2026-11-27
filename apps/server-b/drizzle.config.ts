import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.INGEST_DATABASE_URL ?? "postgres://ingest:ingest@localhost:5433/ingest",
  },
});
