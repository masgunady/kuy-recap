// Rate limit login. Logika murni + antarmuka store, supaya bisa diuji dengan store in-memory
// dan dijalankan di produksi dengan store Postgres (lib/auth/rate-limit-store.ts).

export type RateLimitConfig = { maxFailures: number; windowMs: number };
export const LOGIN_LIMIT: RateLimitConfig = { maxFailures: 5, windowMs: 15 * 60 * 1000 };

export type AttemptRow = { count: number; windowStart: Date };

export interface AttemptStore {
  get(key: string): Promise<AttemptRow | null>;
  /** Tambah satu kegagalan secara atomik (mulai jendela baru bila jendela lama habis). */
  registerFailure(key: string, now: Date, windowMs: number): Promise<void>;
  reset(key: string): Promise<void>;
}

export type LimitStatus = { blocked: false } | { blocked: true; retryAfterSec: number };

export function evaluate(row: AttemptRow | null, now: Date, cfg: RateLimitConfig): LimitStatus {
  if (!row) return { blocked: false };
  const elapsed = now.getTime() - row.windowStart.getTime();
  if (elapsed >= cfg.windowMs) return { blocked: false };
  if (row.count < cfg.maxFailures) return { blocked: false };
  return { blocked: true, retryAfterSec: Math.ceil((cfg.windowMs - elapsed) / 1000) };
}

/** Hasil penambahan satu kegagalan pada baris yang ada. Dipakai store in-memory dan sebagai spesifikasi SQL. */
export function applyFailure(row: AttemptRow | null, now: Date, windowMs: number): AttemptRow {
  if (!row || now.getTime() - row.windowStart.getTime() >= windowMs) {
    return { count: 1, windowStart: now };
  }
  return { count: row.count + 1, windowStart: row.windowStart };
}

export function createLoginLimiter(store: AttemptStore, cfg: RateLimitConfig = LOGIN_LIMIT) {
  return {
    /** Blokir bila SALAH SATU kunci (email atau IP) melewati batas. */
    async check(keys: string[], now = new Date()): Promise<LimitStatus> {
      let worst: LimitStatus = { blocked: false };
      for (const key of keys) {
        const s = evaluate(await store.get(key), now, cfg);
        if (s.blocked && (!worst.blocked || s.retryAfterSec > worst.retryAfterSec)) worst = s;
      }
      return worst;
    },
    async fail(keys: string[], now = new Date()) {
      await Promise.all(keys.map((k) => store.registerFailure(k, now, cfg.windowMs)));
    },
    async succeed(keys: string[]) {
      await Promise.all(keys.map((k) => store.reset(k)));
    },
  };
}

export function loginKeys(email: string, ip: string | null | undefined): string[] {
  const keys = [`email:${email.trim().toLowerCase()}`];
  if (ip) keys.push(`ip:${ip}`);
  return keys;
}
