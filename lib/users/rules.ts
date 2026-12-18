// Aturan keamanan admin (murni). Dipanggil di dalam transaksi yang sudah mengunci semua admin aktif.
import type { UserRole } from "./validation";

export type AdminRow = { id: string };
export type TargetState = { id: string; role: UserRole; isActive: boolean };
export type Change = { role?: UserRole; isActive?: boolean };

export type RuleDenial = "self_change" | "actor_not_admin" | "last_admin" | "target_missing" | "no_change";

export const RULE_MESSAGES: Record<RuleDenial, string> = {
  self_change: "Anda tidak dapat menonaktifkan atau menurunkan role akun Anda sendiri.",
  actor_not_admin: "Anda tidak punya izin untuk aksi ini.",
  last_admin: "Perubahan ini akan menyisakan nol admin aktif. Jadikan user lain admin lebih dulu.",
  target_missing: "User tidak ditemukan.",
  no_change: "Tidak ada perubahan.",
};

/**
 * Putuskan apakah `actor` boleh menerapkan `change` ke `target`.
 * `activeAdmins` = semua admin aktif saat ini (hasil SELECT ... FOR UPDATE).
 */
export function checkChange(
  actorId: string,
  target: TargetState | undefined,
  change: Change,
  activeAdmins: readonly AdminRow[],
): RuleDenial | null {
  if (!target) return "target_missing";
  if (!activeAdmins.some((a) => a.id === actorId)) return "actor_not_admin";
  const nextRole = change.role ?? target.role;
  const nextActive = change.isActive ?? target.isActive;
  if (nextRole === target.role && nextActive === target.isActive) return "no_change";
  if (actorId === target.id) return "self_change";
  const others = activeAdmins.filter((a) => a.id !== target.id).length;
  const remaining = others + (nextRole === "admin" && nextActive ? 1 : 0);
  if (remaining < 1) return "last_admin";
  return null;
}

export const RESEND_COOLDOWN_MS = 5 * 60 * 1000;

/** Sisa jeda (ms) sebelum email undangan/reset boleh dikirim lagi ke user yang sama; 0 bila boleh. */
export function cooldownLeft(lastIssuedAt: Date | null, now: Date): number {
  if (!lastIssuedAt) return 0;
  return Math.max(0, lastIssuedAt.getTime() + RESEND_COOLDOWN_MS - now.getTime());
}

/** Akun yang belum pernah dipakai: belum login dan belum pernah mengatur password. */
export function isPendingInvite(u: { lastLoginAt: Date | null; passwordChangedAt: Date | null }): boolean {
  return !u.lastLoginAt && !u.passwordChangedAt;
}
