import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Hanya dipakai di server. DATABASE_URL = pooler Supabase (mode transaction).
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL belum diatur");

const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };

// prepare: false wajib untuk pooler mode transaction.
const client = globalForDb.pgClient ?? postgres(url, { prepare: false });
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
export * from "./schema";
