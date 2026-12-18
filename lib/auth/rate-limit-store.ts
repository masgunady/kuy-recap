import { eq, sql } from "drizzle-orm";
import { db, loginAttempts } from "@/lib/db";
import type { AttemptStore } from "./rate-limit";

// Satu statement atomik, sama dengan applyFailure() di rate-limit.ts.
export const pgAttemptStore: AttemptStore = {
  async get(key) {
    const [row] = await db.select().from(loginAttempts).where(eq(loginAttempts.key, key));
    return row ? { count: row.count, windowStart: row.windowStart } : null;
  },
  async registerFailure(key, now, windowMs) {
    const expired = sql`${loginAttempts.windowStart} <= ${new Date(now.getTime() - windowMs).toISOString()}::timestamptz`;
    await db
      .insert(loginAttempts)
      .values({ key, count: 1, windowStart: now })
      .onConflictDoUpdate({
        target: loginAttempts.key,
        set: {
          count: sql`case when ${expired} then 1 else ${loginAttempts.count} + 1 end`,
          windowStart: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${loginAttempts.windowStart} end`,
        },
      });
  },
  async reset(key) {
    await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
  },
};
