import { beforeEach, describe, expect, it, vi } from "vitest";

const dbTouched = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: () => { dbTouched(); throw new Error("db tidak boleh disentuh"); } }),
  users: {}, passwordResetTokens: {}, auditLogs: {}, loginAttempts: {},
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/rate-limit-store", () => ({ pgAttemptStore: {} }));

describe("action forgot/reset password (publik)", () => {
  beforeEach(() => dbTouched.mockReset());

  it("hanya dua action diekspor; input tidak valid ditolak sebelum menyentuh DB", async () => {
    const mod = await import("@/app/actions/password-reset-actions");
    expect(Object.keys(mod).sort()).toEqual(["requestResetAction", "resetPasswordAction"]);
    const bad = new FormData();
    bad.set("email", "bukan-email");
    expect(await mod.requestResetAction(undefined, bad)).toMatchObject({ ok: false, error: "Format email tidak valid." });
    const fd = new FormData();
    fd.set("token", "salah");
    fd.set("password", "passwordbaru-123");
    fd.set("confirm", "passwordbaru-123");
    expect(await mod.resetPasswordAction(undefined, fd)).toMatchObject({ ok: false, error: expect.stringMatching(/tidak valid/) });
    expect(dbTouched).not.toHaveBeenCalled();
  });
});
