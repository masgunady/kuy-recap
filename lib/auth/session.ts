// Pembaruan token JWT (murni, lookup DB diinjeksi). Dipakai callback jwt di auth.ts.
export type AppToken = {
  id?: string;
  role?: string;
  isActive?: boolean;
  authAt?: number; // ms epoch saat login; pembanding terhadap password_changed_at
  iat?: number; // detik, bawaan JWT; cadangan untuk token lama tanpa authAt
  [k: string]: unknown;
};
export type UserState = { role: string; isActive: boolean; passwordChangedAt: Date | null };

/** Sesi dicabut bila password diganti setelah sesi diterbitkan. Fail closed bila waktu terbit tak diketahui. */
export function isSessionRevoked(issuedAtMs: number | undefined, passwordChangedAt: Date | null): boolean {
  if (!passwordChangedAt) return false;
  if (issuedAtMs === undefined) return true;
  return issuedAtMs < passwordChangedAt.getTime();
}

export async function refreshToken<T extends AppToken>(
  token: T,
  loggedIn: { id?: string } | undefined,
  lookup: (id: string) => Promise<UserState | undefined>,
  now = Date.now(),
): Promise<T & AppToken> {
  if (loggedIn?.id) {
    token.id = loggedIn.id;
    token.authAt = now;
  }
  if (!token.id) return token;
  try {
    const row = await lookup(token.id);
    const issuedAt = token.authAt ?? (token.iat !== undefined ? token.iat * 1000 : undefined);
    token.role = row?.role;
    token.isActive = row?.isActive === true && !isSessionRevoked(issuedAt, row.passwordChangedAt);
  } catch {
    token.isActive = false;
  }
  return token;
}
