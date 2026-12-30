import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { createWorkersDb, isCloudflareWorkers } from "./workers";

// Singleton pattern to reuse connection in dev
const globalForDb = globalThis as unknown as {
  conn: postgres.Sql | undefined;
};

// Drizzle reads timestamp-without-time-zone fields as UTC, including defaults from now().
const connection = { TimeZone: "UTC" };

const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://user:password@localhost:5432/solosass";

function connect(url: string, options?: postgres.Options<Record<string, never>>) {
  return drizzle(postgres(url, { ...options, connection }), { schema });
}

export type DB = ReturnType<typeof connect>;

function createSharedDb(): DB {
  const conn = globalForDb.conn ?? postgres(databaseUrl, { connection });
  if (process.env.NODE_ENV !== "production") globalForDb.conn = conn;
  return drizzle(conn, { schema });
}

export const db: DB = isCloudflareWorkers()
  ? createWorkersDb((hyperdriveUrl) => connect(hyperdriveUrl ?? databaseUrl, { max: 5 }))
  : createSharedDb();
