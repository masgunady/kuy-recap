// Logika otorisasi murni (tanpa I/O) supaya mudah diuji.

export type Role = "admin" | "operator";

export type Permission =
  | "recap" // jalankan rekap
  | "history" // simpan, lihat, dan ekspor history rekap (Fase 5)
  | "delete_history" // hapus history rekap (admin saja)
  | "manage_devices" // CRUD device dan line (Fase 3)
  | "manage_employees" // CRUD karyawan pengamanan (Fase 4)
  | "manage_users"; // kelola akun: buat, ubah role, aktif/nonaktif, kirim reset (Fase 6b, admin saja)

const OPERATOR: Permission[] = ["recap", "history"];
const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  admin: new Set<Permission>([...OPERATOR, "delete_history", "manage_devices", "manage_employees", "manage_users"]),
  operator: new Set<Permission>(OPERATOR),
};

export function can(role: string | null | undefined, permission: Permission): boolean {
  if (role !== "admin" && role !== "operator") return false;
  return ROLE_PERMISSIONS[role].has(permission);
}

export type SessionUser = { id?: string; role?: string | null; isActive?: boolean | null };

export type AuthzResult =
  | { ok: true; userId: string; role: Role }
  | { ok: false; reason: "unauthenticated" | "inactive" | "forbidden" };

// Fail closed: sesi tanpa user, tanpa id, atau isActive bukan `true` ditolak.
export function authorize(
  user: SessionUser | null | undefined,
  permission: Permission,
): AuthzResult {
  if (!user || !user.id) return { ok: false, reason: "unauthenticated" };
  if (user.isActive !== true) return { ok: false, reason: "inactive" };
  if (!can(user.role, permission)) return { ok: false, reason: "forbidden" };
  return { ok: true, userId: user.id, role: user.role as Role };
}

// Dipakai saat login: user harus ada dan aktif sebelum password diperiksa.
export function canLogin(user: { isActive: boolean } | null | undefined): boolean {
  return !!user && user.isActive === true;
}
