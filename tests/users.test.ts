import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeMailer } from "@/lib/mail/mailer";
import { authorize } from "@/lib/auth/authorize";
import { refreshToken } from "@/lib/auth/session";
import { hashResetToken, INVITE_TOKEN_TTL_MS, RESET_TOKEN_TTL_MS, resetExpiry } from "@/lib/auth/reset-token";
import { inviteEmail } from "@/lib/mail/templates";
import { parseActiveFlag, parseCreateUserInput, parseRole, parseUserId } from "@/lib/users/validation";
import { checkChange, cooldownLeft, isPendingInvite, RESEND_COOLDOWN_MS } from "@/lib/users/rules";
import { nextSort, sortUsers } from "@/lib/users/sort";
import { createUserFlow, sendAccessEmailFlow, DUPLICATE_EMAIL_MESSAGE, type AccessDeps, type CreateDeps } from "@/lib/users/admin-flow";

describe("validasi input user", () => {
  it("email dinormalisasi (trim, huruf kecil), nama dirapikan", () => {
    expect(parseCreateUserInput({ email: "  Budi@Example.COM ", name: "  Budi   S ", role: "admin" })).toEqual({
      ok: true,
      data: { email: "budi@example.com", np: null, name: "Budi S", role: "admin" },
    });
  });
  it("menolak email buruk, nama kosong/panjang, role tak dikenal, dan bukan objek", () => {
    expect(parseCreateUserInput({ email: "x", name: "A", role: "admin" })).toMatchObject({ ok: false, error: "Format email tidak valid." });
    expect(parseCreateUserInput({ email: "a@b.co", name: "  ", role: "admin" }).ok).toBe(false);
    expect(parseCreateUserInput({ email: "a@b.co", name: "x".repeat(121), role: "admin" }).ok).toBe(false);
    expect(parseCreateUserInput({ email: "a@b.co", name: "A", role: "superuser" }).ok).toBe(false);
    expect(parseCreateUserInput({ email: "a@b.co", name: "A" }).ok).toBe(false);
    expect(parseCreateUserInput(null).ok).toBe(false);
    expect(parseCreateUserInput({ email: "a@b.co", name: "A", role: "admin", passwordHash: "x" })).toMatchObject({ ok: true, data: { email: "a@b.co", np: null, name: "A", role: "admin" } });
  });
  it("id, role, dan flag", () => {
    expect(parseUserId("nope").ok).toBe(false);
    expect(parseUserId("0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b").ok).toBe(true);
    expect(parseRole("root").ok).toBe(false);
    expect(parseActiveFlag("false").ok).toBe(false);
    expect(parseActiveFlag(false)).toEqual({ ok: true, data: false });
  });
});

describe("aturan admin (murni)", () => {
  const A = { id: "a" }, B = { id: "b" };
  const t = (id: string, role: "admin" | "operator" = "admin", isActive = true) => ({ id, role, isActive });
  it("admin boleh menurunkan/menonaktifkan admin lain bila masih ada admin tersisa", () => {
    expect(checkChange("a", t("b"), { role: "operator" }, [A, B])).toBeNull();
    expect(checkChange("a", t("b"), { isActive: false }, [A, B])).toBeNull();
  });
  it("tidak boleh mengubah diri sendiri (role maupun status)", () => {
    expect(checkChange("a", t("a"), { role: "operator" }, [A, B])).toBe("self_change");
    expect(checkChange("a", t("a"), { isActive: false }, [A, B])).toBe("self_change");
  });
  it("aktor harus admin aktif: kalah serentak atau bukan admin ditolak (jaminan admin tersisa ≥ 1)", () => {
    // Aktor sudah bukan admin aktif (kalah serentak): ditolak.
    expect(checkChange("b", t("a"), { role: "operator" }, [A])).toBe("actor_not_admin");
    // Aktor admin lain tidak ada di daftar terkunci ⇒ tidak bisa lolos.
    expect(checkChange("z", t("a"), { isActive: false }, [A])).toBe("actor_not_admin");
  });
  it("hitungan sisa admin: target non-admin atau sudah nonaktif tidak mengurangi", () => {
    expect(checkChange("a", t("o", "operator"), { isActive: false }, [A])).toBeNull();
    expect(checkChange("a", t("o", "operator"), { role: "admin" }, [A])).toBeNull();
  });
  it("menaikkan operator ke admin, dan mengaktifkan kembali, tidak pernah dianggap mengurangi admin", () => {
    expect(checkChange("a", t("x", "admin", false), { isActive: true }, [A])).toBeNull();
  });
  it("target hilang dan tanpa perubahan", () => {
    expect(checkChange("a", undefined, { role: "operator" }, [A])).toBe("target_missing");
    expect(checkChange("a", t("b"), { role: "admin" }, [A, B])).toBe("no_change");
  });
  it("jeda kirim ulang 5 menit dan deteksi undangan belum dipakai", () => {
    const now = new Date("2026-12-19T10:00:00Z");
    expect(cooldownLeft(null, now)).toBe(0);
    expect(cooldownLeft(new Date(now.getTime() - 60_000), now)).toBe(RESEND_COOLDOWN_MS - 60_000);
    expect(cooldownLeft(new Date(now.getTime() - RESEND_COOLDOWN_MS), now)).toBe(0);
    expect(isPendingInvite({ lastLoginAt: null, passwordChangedAt: null })).toBe(true);
    expect(isPendingInvite({ lastLoginAt: now, passwordChangedAt: null })).toBe(false);
    expect(isPendingInvite({ lastLoginAt: null, passwordChangedAt: now })).toBe(false);
  });
});

describe("masa berlaku token", () => {
  it("undangan 72 jam, reset 30 menit", () => {
    const now = new Date("2026-12-19T10:00:00Z");
    expect(INVITE_TOKEN_TTL_MS).toBe(72 * 3600_000);
    expect(resetExpiry(now).getTime() - now.getTime()).toBe(RESET_TOKEN_TTL_MS);
    expect(resetExpiry(now, INVITE_TOKEN_TTL_MS).getTime() - now.getTime()).toBe(INVITE_TOKEN_TTL_MS);
  });
});

const NOW = new Date("2026-12-19T10:00:00Z");
const origin = () => "https://app.example.test";

describe("buat akun + undangan (FakeMailer)", () => {
  function mk(over: Partial<CreateDeps> = {}) {
    const mailer = new FakeMailer();
    const created: Parameters<CreateDeps["createUser"]>[0][] = [];
    const logs: string[] = [];
    const deps: CreateDeps = {
      mailer: () => mailer, origin, log: (m) => logs.push(m), now: () => NOW,
      hash: async (p) => `h:${p}`,
      createUser: async (a) => { created.push(a); return { ok: true, id: "new-id" }; },
      ...over,
    };
    return { deps, mailer, created, logs };
  }
  const input = { email: "baru@example.com", np: null, name: "Baru", role: "operator" as const };

  it("password acak tak diketahui admin; hanya hash token tersimpan; email memuat tautan APP_URL", async () => {
    const { deps, mailer, created } = mk();
    const r = await createUserFlow(deps, "admin-1", input);
    expect(r).toEqual({ ok: true, data: { id: "new-id", emailSent: true } });
    expect(created[0].actorId).toBe("admin-1");
    expect(created[0].passwordHash).toMatch(/^h:[A-Za-z0-9_-]{43}$/); // 32 byte acak
    expect(mailer.sent).toHaveLength(1);
    const url = mailer.sent[0].text.match(/https:\/\/app\.example\.test\/reset-password\?token=([\w-]+)/);
    expect(url).not.toBeNull();
    expect(hashResetToken(url![1])).toBe(created[0].tokenHash);
    expect(created[0].tokenHash).not.toContain(url![1]);
    expect(mailer.sent[0].to).toBe("baru@example.com");
    expect(mailer.sent[0].text).toContain("72 jam");
  });
  it("email sudah ada: error jelas untuk admin, tanpa email", async () => {
    const { deps, mailer } = mk({ createUser: async () => ({ ok: false, reason: "duplicate" }) });
    expect(await createUserFlow(deps, "a", input)).toEqual({ ok: false, error: DUPLICATE_EMAIL_MESSAGE });
    expect(mailer.sent).toHaveLength(0);
  });
  it("email gagal dikirim: akun tetap dibuat, emailSent false, log tanpa tautan/alamat", async () => {
    const failing = { send: async () => { throw new Error("boom baru@example.com https://x/reset-password?token=abc"); } };
    const { deps, logs } = mk({ mailer: () => failing });
    const r = await createUserFlow(deps, "a", input);
    expect(r).toEqual({ ok: true, data: { id: "new-id", emailSent: false } });
    expect(logs.join()).not.toMatch(/baru@|token=|boom/);
  });
  it("templat undangan menyebut masa berlaku dan meng-escape nama", () => {
    const m = inviteEmail({ to: "a@b.co", name: "<b>X</b>", url: "https://h/reset-password?token=t&x=1" });
    expect(m.html).not.toContain("<b>X</b>");
    expect(m.html).toContain("&lt;b&gt;");
    expect(m.html).toContain("&amp;x=1");
  });
});

describe("kirim ulang undangan / reset oleh admin", () => {
  const target = { id: "t", email: "t@example.com", name: "Target", isActive: true, lastLoginAt: null as Date | null, passwordChangedAt: null as Date | null };
  function mk(over: Partial<AccessDeps> = {}, tgt: Partial<typeof target> | null = {}) {
    const mailer = new FakeMailer();
    const issued: { hash: string; ttl: number }[] = [];
    const audits: Parameters<AccessDeps["audit"]>[0][] = [];
    const deps: AccessDeps = {
      mailer: () => mailer, origin, log: () => {}, now: () => NOW,
      findTarget: async () => (tgt === null ? null : { ...target, ...tgt }),
      lastIssuedAt: async () => null,
      issueToken: async (_u, hash, _n, ttl) => { issued.push({ hash, ttl }); },
      audit: async (a) => { audits.push(a); },
      ...over,
    };
    return { deps, mailer, issued, audits };
  }
  it("akun belum pernah dipakai: undangan 72 jam", async () => {
    const { deps, mailer, issued, audits } = mk();
    expect(await sendAccessEmailFlow(deps, "admin", "t")).toEqual({ ok: true, data: { kind: "invite", emailSent: true } });
    expect(issued[0].ttl).toBe(INVITE_TOKEN_TTL_MS);
    expect(mailer.sent[0].subject).toMatch(/Akun Anda sudah dibuat/);
    expect(audits).toEqual([{ actorId: "admin", targetId: "t", action: "user.invite_send", meta: { emailSent: true } }]);
  });
  it("akun yang sudah dipakai: reset 30 menit", async () => {
    const { deps, mailer, issued, audits } = mk({}, { lastLoginAt: NOW });
    expect(await sendAccessEmailFlow(deps, "admin", "t")).toEqual({ ok: true, data: { kind: "reset", emailSent: true } });
    expect(issued[0].ttl).toBe(RESET_TOKEN_TTL_MS);
    expect(mailer.sent[0].subject).toBe("Atur ulang password Anda");
    expect(audits[0].action).toBe("user.reset_send");
  });
  it("ditolak: diri sendiri, user tak ada, nonaktif, dan dalam jeda 5 menit (tanpa token/email)", async () => {
    for (const [deps, id, re] of [
      [mk().deps, "admin", /Lupa password/],
      [mk({}, null).deps, "t", /tidak ditemukan/],
      [mk({}, { isActive: false }).deps, "t", /nonaktif/],
      [mk({ lastIssuedAt: async () => new Date(NOW.getTime() - 60_000) }).deps, "t", /4 menit/],
    ] as const) {
      const r = await sendAccessEmailFlow(deps, "admin", id);
      expect(r).toMatchObject({ ok: false, error: expect.stringMatching(re) });
    }
    const { deps, mailer, issued } = mk({ lastIssuedAt: async () => NOW });
    await sendAccessEmailFlow(deps, "admin", "t");
    expect(issued).toHaveLength(0);
    expect(mailer.sent).toHaveLength(0);
  });
  it("audit tidak memuat password, token, atau email", async () => {
    const { deps, audits } = mk();
    await sendAccessEmailFlow(deps, "admin", "t");
    const dump = JSON.stringify(audits);
    expect(dump).not.toMatch(/@|token|password|reset-password/i);
  });
});

describe("efek ke sesi yang sedang berjalan", () => {
  const row = (role: string, isActive: boolean, changed: Date | null = null) => async () => ({ role, isActive, passwordChangedAt: changed });
  const asUser = (t: { id?: string; role?: string; isActive?: boolean }) => ({ id: t.id, role: t.role, isActive: t.isActive });
  it("role diturunkan: request berikutnya langsung kehilangan manage_users tanpa login ulang", async () => {
    const t0 = await refreshToken({ id: "u", authAt: 1000 }, undefined, row("admin", true));
    expect(authorize(asUser(t0), "manage_users").ok).toBe(true);
    const t1 = await refreshToken(t0, undefined, row("operator", true));
    expect(authorize(asUser(t1), "manage_users")).toEqual({ ok: false, reason: "forbidden" });
    expect(authorize(asUser(t1), "recap").ok).toBe(true);
  });
  it("dinonaktifkan: request berikutnya ditolak", async () => {
    const t0 = await refreshToken({ id: "u", authAt: 1000 }, undefined, row("admin", true));
    const t1 = await refreshToken(t0, undefined, row("admin", false));
    expect(authorize(asUser(t1), "recap")).toEqual({ ok: false, reason: "inactive" });
  });
  it("perubahan role tidak mencabut sesi (tidak menggeser password_changed_at), diaktifkan kembali berlaku lagi", async () => {
    const t1 = await refreshToken({ id: "u", authAt: 1000 }, undefined, row("operator", true, null));
    expect(t1.isActive).toBe(true);
    const off = await refreshToken(t1, undefined, row("operator", false));
    const on = await refreshToken(off, undefined, row("operator", true));
    expect(on.isActive).toBe(true);
  });
});

describe("pengurutan tabel user", () => {
  const mk = (email: string, name: string, role: string, isActive: boolean, by: string | null, createdAt: string, last: string | null) =>
    ({ email, name, role, isActive, createdByName: by, createdAt, lastLoginAt: last });
  const rows = [
    mk("b@x", "Budi", "operator", true, "Admin", "2026-02-01T00:00:00Z", null),
    mk("a@x", "ani", "admin", false, null, "2026-01-01T00:00:00Z", "2026-03-01T00:00:00Z"),
    mk("c@x", "Citra", "operator", true, "Admin", "2026-03-01T00:00:00Z", "2026-02-01T00:00:00Z"),
  ];
  const emails = (s: Parameters<typeof sortUsers>[1]) => sortUsers(rows, s).map((r) => r.email);
  it("tanpa sort urutan awal; teks tak peka huruf besar-kecil", () => {
    expect(emails(null)).toEqual(["b@x", "a@x", "c@x"]);
    expect(emails({ key: "name", dir: "asc" })).toEqual(["a@x", "b@x", "c@x"]);
  });
  it("tanggal: kosong selalu di akhir di kedua arah", () => {
    expect(emails({ key: "lastLoginAt", dir: "asc" })).toEqual(["c@x", "a@x", "b@x"]);
    expect(emails({ key: "lastLoginAt", dir: "desc" })).toEqual(["a@x", "c@x", "b@x"]);
    expect(emails({ key: "createdAt", dir: "desc" })).toEqual(["c@x", "b@x", "a@x"]);
  });
  it("dibuat oleh kosong di akhir, status aktif dulu saat asc, klik berulang", () => {
    expect(emails({ key: "createdBy", dir: "desc" }).at(-1)).toBe("a@x");
    expect(emails({ key: "status", dir: "asc" }).at(-1)).toBe("a@x");
    expect(nextSort(nextSort(null, "role"), "role")).toEqual({ key: "role", dir: "desc" });
  });
});

// ---- Otorisasi action: operator, tanpa sesi, nonaktif ditolak di SEMUA action dan DB tidak tersentuh ----
const requireAccess = vi.hoisted(() => vi.fn());
const dbTouched = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/guard", () => ({
  requireAccess: (p: string) => requireAccess(p),
  denialMessage: (r: { reason: string }) => `ditolak:${r.reason}`,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => {
  const trap = () => new Proxy({}, { get: () => { dbTouched(); throw new Error("db tidak boleh disentuh"); } });
  return { db: trap(), users: {}, auditLogs: {}, passwordResetTokens: {}, loginAttempts: {} };
});

describe("otorisasi server action user", () => {
  beforeEach(() => { requireAccess.mockReset(); dbTouched.mockReset(); });
  const ID = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
  const args: Record<string, unknown[]> = {
    createUserAction: [{ email: "a@b.co", name: "A", role: "admin" }],
    setUserRoleAction: [ID, "admin"],
    setUserActiveAction: [ID, false],
    sendUserAccessEmailAction: [ID],
    setUserNpAction: [ID, "NP1"],
  };
  it.each([
    ["operator", { ok: false, reason: "forbidden" }],
    ["tanpa sesi", { ok: false, reason: "unauthenticated" }],
    ["user nonaktif", { ok: false, reason: "inactive" }],
  ])("menolak %s di semua action dan tidak menyentuh DB", async (_n, denial) => {
    requireAccess.mockResolvedValue(denial);
    const mod = await import("@/app/actions/user-actions");
    const names = Object.keys(mod).filter((k) => typeof (mod as Record<string, unknown>)[k] === "function");
    // Action baru tanpa argumen uji menggagalkan test ini.
    expect([...names].sort()).toEqual(Object.keys(args).sort());
    for (const n of names) {
      const res = await (mod as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[n](...args[n]);
      expect(res).toEqual({ ok: false, error: `ditolak:${(denial as { reason: string }).reason}` });
    }
    expect(requireAccess).toHaveBeenCalledTimes(names.length);
    expect(requireAccess.mock.calls.every(([p]) => p === "manage_users")).toBe(true);
    expect(dbTouched).not.toHaveBeenCalled();
  });
  it("admin dengan input tidak valid ditolak sebelum menyentuh DB", async () => {
    requireAccess.mockResolvedValue({ ok: true, userId: "adm", role: "admin" });
    const mod = await import("@/app/actions/user-actions");
    expect(await mod.createUserAction({ email: "x", name: "A", role: "admin" })).toMatchObject({ ok: false });
    expect(await mod.setUserRoleAction("bukan-uuid", "admin")).toMatchObject({ ok: false });
    expect(await mod.setUserRoleAction(ID, "root")).toMatchObject({ ok: false });
    expect(await mod.setUserActiveAction(ID, "false")).toMatchObject({ ok: false });
    expect(await mod.sendUserAccessEmailAction("x")).toMatchObject({ ok: false });
    expect(dbTouched).not.toHaveBeenCalled();
  });
});

describe("NP user dan identitas login", () => {
  it("NP dinormalisasi huruf besar; kosong jadi null; karakter aneh ditolak", async () => {
    const { parseNp } = await import("@/lib/users/validation");
    expect(parseNp(" ab-123 ")).toEqual({ ok: true, data: "AB-123" });
    expect(parseNp("  ")).toEqual({ ok: true, data: null });
    expect(parseNp(undefined)).toEqual({ ok: true, data: null });
    expect(parseNp("a b").ok).toBe(false);
    expect(parseNp("a@b").ok).toBe(false);
    expect(parseNp("x".repeat(31)).ok).toBe(false);
  });
  it("buat user menerima NP opsional", () => {
    expect(parseCreateUserInput({ email: "a@b.co", np: "np9", name: "A", role: "admin" })).toMatchObject({ ok: true, data: { np: "NP9" } });
    expect(parseCreateUserInput({ email: "a@b.co", name: "A", role: "admin" })).toMatchObject({ ok: true, data: { np: null } });
  });
  it("identitas login: '@' = email (huruf kecil), selain itu NP (huruf besar)", async () => {
    const { parseLoginIdentifier } = await import("@/lib/auth/identifier");
    expect(parseLoginIdentifier(" Budi@Contoh.com ")).toEqual({ kind: "email", value: "budi@contoh.com" });
    expect(parseLoginIdentifier(" np123 ")).toEqual({ kind: "np", value: "NP123" });
    expect(parseLoginIdentifier("  ")).toBeNull();
    expect(parseLoginIdentifier(null)).toBeNull();
  });
});
