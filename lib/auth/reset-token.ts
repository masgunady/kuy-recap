// Token reset password (murni, tanpa DB). 32 byte dari CSPRNG, hanya hash SHA-256 yang disimpan.
import { createHash, randomBytes } from "node:crypto";

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
export const INVITE_TOKEN_TTL_MS = 72 * 60 * 60 * 1000; // undangan akun baru (Fase 6b)
export const RESET_TOKEN_BYTES = 32;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // base64url dari 32 byte

export function generateResetToken(): { token: string; hash: string } {
  const token = randomBytes(RESET_TOKEN_BYTES).toString("base64url");
  return { token, hash: hashResetToken(token) };
}

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function looksLikeToken(t: unknown): t is string {
  return typeof t === "string" && TOKEN_RE.test(t);
}

export function resetExpiry(now: Date, ttlMs: number = RESET_TOKEN_TTL_MS): Date {
  return new Date(now.getTime() + ttlMs);
}
