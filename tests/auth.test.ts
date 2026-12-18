import { describe, expect, it } from "vitest";
import { authorize, can, canLogin } from "@/lib/auth/authorize";
import {
  applyFailure,
  createLoginLimiter,
  loginKeys,
  type AttemptRow,
  type AttemptStore,
} from "@/lib/auth/rate-limit";

describe("authorize", () => {
  const user = (over = {}) => ({ id: "u1", role: "operator", isActive: true, ...over });

  it("menolak tanpa sesi atau tanpa id", () => {
    expect(authorize(null, "recap")).toEqual({ ok: false, reason: "unauthenticated" });
    expect(authorize({ role: "admin", isActive: true }, "recap")).toEqual({ ok: false, reason: "unauthenticated" });
  });
  it("menolak user tidak aktif walau role admin, dan fail closed bila isActive tidak jelas", () => {
    expect(authorize(user({ role: "admin", isActive: false }), "recap")).toEqual({ ok: false, reason: "inactive" });
    expect(authorize(user({ isActive: undefined }), "recap")).toEqual({ ok: false, reason: "inactive" });
  });
  it("operator boleh rekap dan history, tidak boleh kelola device/karyawan", () => {
    expect(authorize(user(), "recap").ok).toBe(true);
    expect(authorize(user(), "history").ok).toBe(true);
    expect(authorize(user(), "manage_devices")).toEqual({ ok: false, reason: "forbidden" });
    expect(authorize(user(), "manage_employees")).toEqual({ ok: false, reason: "forbidden" });
    expect(authorize(user(), "manage_users")).toEqual({ ok: false, reason: "forbidden" });
  });
  it("admin boleh semuanya", () => {
    for (const p of ["recap", "history", "manage_devices", "manage_employees", "manage_users"] as const)
      expect(authorize(user({ role: "admin" }), p).ok).toBe(true);
  });
  it("role tak dikenal ditolak", () => {
    expect(can("superuser", "recap")).toBe(false);
    expect(can(undefined, "recap")).toBe(false);
  });
  it("canLogin hanya untuk user ada dan aktif", () => {
    expect(canLogin(null)).toBe(false);
    expect(canLogin({ isActive: false })).toBe(false);
    expect(canLogin({ isActive: true })).toBe(true);
  });
});

function memoryStore(): AttemptStore {
  const rows = new Map<string, AttemptRow>();
  return {
    async get(k) { return rows.get(k) ?? null; },
    async registerFailure(k, now, windowMs) { rows.set(k, applyFailure(rows.get(k) ?? null, now, windowMs)); },
    async reset(k) { rows.delete(k); },
  };
}

describe("rate limit login", () => {
  const cfg = { maxFailures: 3, windowMs: 60_000 };
  const t0 = new Date("2026-12-18T10:00:00Z");
  const at = (s: number) => new Date(t0.getTime() + s * 1000);

  it("memblokir setelah batas kegagalan dan melaporkan sisa waktu", async () => {
    const l = createLoginLimiter(memoryStore(), cfg);
    const keys = loginKeys("A@x.com", "1.1.1.1");
    for (let i = 0; i < 2; i++) await l.fail(keys, at(i));
    expect((await l.check(keys, at(3))).blocked).toBe(false);
    await l.fail(keys, at(3));
    expect(await l.check(keys, at(10))).toEqual({ blocked: true, retryAfterSec: 50 });
  });
  it("jendela habis membuka blokir dan mulai hitung dari awal", async () => {
    const l = createLoginLimiter(memoryStore(), cfg);
    const keys = loginKeys("a@x.com", null);
    for (let i = 0; i < 3; i++) await l.fail(keys, at(i));
    expect((await l.check(keys, at(30))).blocked).toBe(true);
    expect((await l.check(keys, at(61))).blocked).toBe(false);
    await l.fail(keys, at(62));
    expect((await l.check(keys, at(63))).blocked).toBe(false);
  });
  it("login berhasil mereset counter", async () => {
    const l = createLoginLimiter(memoryStore(), cfg);
    const keys = loginKeys("a@x.com", "2.2.2.2");
    await l.fail(keys, at(0)); await l.fail(keys, at(1));
    await l.succeed(keys);
    await l.fail(keys, at(2));
    expect((await l.check(keys, at(3))).blocked).toBe(false);
  });
  it("blokir per IP berlaku untuk email lain, email dinormalisasi", async () => {
    const l = createLoginLimiter(memoryStore(), cfg);
    for (let i = 0; i < 3; i++) await l.fail(loginKeys("a@x.com", "9.9.9.9"), at(i));
    expect((await l.check(loginKeys("lain@x.com", "9.9.9.9"), at(4))).blocked).toBe(true);
    expect((await l.check(loginKeys(" A@X.com ", null), at(4))).blocked).toBe(true);
    expect((await l.check(loginKeys("lain@x.com", "8.8.8.8"), at(4))).blocked).toBe(false);
  });
});
