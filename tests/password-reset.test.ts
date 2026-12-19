import { describe, expect, it, vi } from "vitest";
import { applyFailure, type AttemptRow, type AttemptStore } from "@/lib/auth/rate-limit";
import { validatePassword } from "@/lib/auth/password-policy";
import { generateResetToken, hashResetToken, looksLikeToken, resetExpiry, RESET_TOKEN_TTL_MS } from "@/lib/auth/reset-token";
import { parseRequestInput, parseResetInput } from "@/lib/auth/reset-validation";
import { GENERIC_REQUEST_MESSAGE, IP_LIMITED_MESSAGE, requestPasswordReset, type RequestDeps } from "@/lib/auth/password-reset";
import { isSessionRevoked, refreshToken } from "@/lib/auth/session";
import { authConfig, PUBLIC_PATHS } from "@/auth.config";
import { FakeMailer, MailConfigError, createMailer, getAppOrigin, ConsoleMailer, SmtpMailer } from "@/lib/mail/mailer";
import { passwordChangedEmail, resetEmail, resetUrl } from "@/lib/mail/templates";
import type { ResetUser } from "@/lib/auth/reset-queries";

function memoryStore(): AttemptStore {
  const rows = new Map<string, AttemptRow>();
  return {
    async get(k) { return rows.get(k) ?? null; },
    async registerFailure(k, now, w) { rows.set(k, applyFailure(rows.get(k) ?? null, now, w)); },
    async reset(k) { rows.delete(k); },
  };
}

describe("kebijakan password dan validasi", () => {
  it("minimal 8 karakter, maksimal 72 byte, wajib huruf + angka + simbol", () => {
    expect(validatePassword("Ab1!xyz")).toMatch(/minimal 8/);
    expect(validatePassword("Ab1!xyzw")).toBeNull();
    expect(validatePassword("a1!" + "a".repeat(69))).toBeNull(); // 72 byte
    expect(validatePassword("a1!" + "a".repeat(70))).toMatch(/maksimal 72/);
    expect(validatePassword("é1!" + "é".repeat(35))).toMatch(/maksimal 72/); // 73 byte
    expect(validatePassword("abcdefgh1")).toMatch(/huruf, angka, dan simbol/); // tanpa simbol
    expect(validatePassword("abcdefg!")).toMatch(/huruf, angka, dan simbol/); // tanpa angka
    expect(validatePassword("12345678!")).toMatch(/huruf, angka, dan simbol/); // tanpa huruf
    expect(validatePassword("abc 1234")).toBeNull(); // spasi dihitung simbol
  });
  it("email dinormalisasi dan format dicek", () => {
    expect(parseRequestInput({ email: "  Budi@Contoh.COM " })).toEqual({ ok: true, data: { email: "budi@contoh.com" } });
    expect(parseRequestInput({ email: "bukan-email" }).ok).toBe(false);
    expect(parseRequestInput({ email: "" }).ok).toBe(false);
    expect(parseRequestInput({ email: null }).ok).toBe(false);
  });
  it("reset: token, kebijakan, dan konfirmasi", () => {
    const { token } = generateResetToken();
    const ok = { token, password: "passwordbaru-123", confirm: "passwordbaru-123" };
    expect(parseResetInput(ok)).toEqual({ ok: true, data: { token, password: ok.password } });
    expect(parseResetInput({ ...ok, token: "pendek" }).ok).toBe(false);
    expect(parseResetInput({ ...ok, token: undefined }).ok).toBe(false);
    expect(parseResetInput({ ...ok, password: "A1!pnd", confirm: "A1!pnd" })).toMatchObject({ ok: false, error: expect.stringMatching(/minimal 8/) });
    expect(parseResetInput({ ...ok, confirm: "beda-sekali-123" })).toEqual({ ok: false, error: "Konfirmasi password tidak sama." });
  });
});

describe("token reset", () => {
  it("32 byte acak, unik, dan hanya hash SHA-256 yang dipakai untuk penyimpanan", () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(Buffer.from(a.token, "base64url")).toHaveLength(32);
    expect(a.token).not.toBe(b.token);
    expect(looksLikeToken(a.token)).toBe(true);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).toBe(hashResetToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });
  it("kedaluwarsa 30 menit", () => {
    const now = new Date("2026-12-19T10:00:00Z");
    expect(RESET_TOKEN_TTL_MS).toBe(30 * 60 * 1000);
    expect(resetExpiry(now).toISOString()).toBe("2026-12-19T10:30:00.000Z");
  });
  it("bentuk token ditolak bila bukan 43 karakter base64url", () => {
    expect(looksLikeToken("x".repeat(42))).toBe(false);
    expect(looksLikeToken("x".repeat(43) + "!")).toBe(false);
    expect(looksLikeToken(`${"x".repeat(42)}!`)).toBe(false);
    expect(looksLikeToken(123)).toBe(false);
  });
});

describe("permintaan reset: respons generik dan rate limit", () => {
  const user: ResetUser = { id: "u1", email: "budi@contoh.com", name: "Budi", isActive: true };
  function setup(users: ResetUser[] = [user], env: Partial<{ mailFails: boolean }> = {}) {
    const mailer = new FakeMailer();
    if (env.mailFails) mailer.send = async () => { throw new Error("smtp budi@contoh.com ditolak"); };
    const issued: { userId: string; hash: string }[] = [];
    const logs: string[] = [];
    const tasks: (() => Promise<void>)[] = [];
    const calls = { idle: 0, audit: 0 };
    const deps: RequestDeps = {
      store: memoryStore(),
      findUser: async (e) => users.find((u) => u.email === e) ?? null,
      issueToken: async (userId, hash) => { issued.push({ userId, hash }); },
      idleWork: async () => { calls.idle++; },
      audit: async () => { calls.audit++; },
      mailer: () => mailer,
      origin: () => "https://app.contoh.id",
      defer: (t) => { tasks.push(t); },
      log: (m) => logs.push(m),
      now: () => new Date("2026-12-19T10:00:00Z"),
    };
    const flush = async () => { for (const t of tasks.splice(0)) await t(); };
    return { deps, mailer, issued, logs, calls, flush };
  }

  it("respons identik untuk email terdaftar, tidak terdaftar, dan nonaktif", async () => {
    const s = setup([user, { id: "u2", email: "off@contoh.com", name: "Off", isActive: false }]);
    const a = await requestPasswordReset(s.deps, "budi@contoh.com", "1.1.1.1");
    const b = await requestPasswordReset(s.deps, "tidakada@contoh.com", "1.1.1.2");
    const c = await requestPasswordReset(s.deps, "off@contoh.com", "1.1.1.3");
    expect(a).toEqual({ ok: true, message: GENERIC_REQUEST_MESSAGE });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    await s.flush();
    expect(s.mailer.sent).toHaveLength(1); // hanya akun aktif yang menerima email
    expect(s.issued).toHaveLength(1);
    expect(s.calls.idle).toBe(2); // jalur setara untuk dua email lain
  });

  it("email dikirim lewat defer (tidak menunda respons) dan tautan memakai origin konfigurasi", async () => {
    const s = setup();
    await requestPasswordReset(s.deps, "budi@contoh.com", null);
    expect(s.mailer.sent).toHaveLength(0); // belum jalan sebelum defer dieksekusi
    await s.flush();
    const msg = s.mailer.sent[0];
    expect(msg.to).toBe("budi@contoh.com");
    const m = msg.text.match(/https:\/\/app\.contoh\.id\/reset-password\?token=([\w-]+)/);
    expect(m).not.toBeNull();
    expect(hashResetToken(m![1])).toBe(s.issued[0].hash); // yang tersimpan hanya hash
    expect(s.issued[0].hash).not.toBe(m![1]);
  });

  it("kegagalan kirim email tidak sampai ke user dan log tidak memuat token atau alamat", async () => {
    const s = setup([user], { mailFails: true });
    const r = await requestPasswordReset(s.deps, "budi@contoh.com", null);
    expect(r.ok).toBe(true);
    await s.flush();
    expect(s.logs).toHaveLength(1);
    expect(s.logs[0]).not.toContain("budi@contoh.com");
  });

  it("email: permintaan ke-4 dalam sejam tetap generik tetapi tidak mengirim email", async () => {
    const s = setup();
    for (let i = 0; i < 3; i++) expect((await requestPasswordReset(s.deps, "budi@contoh.com", `9.9.9.${i}`)).ok).toBe(true);
    await s.flush();
    expect(s.mailer.sent).toHaveLength(3);
    const r = await requestPasswordReset(s.deps, "budi@contoh.com", "9.9.9.9");
    expect(r).toEqual({ ok: true, message: GENERIC_REQUEST_MESSAGE });
    await s.flush();
    expect(s.mailer.sent).toHaveLength(3);
    // email tak terdaftar berperilaku sama (tidak bisa dibedakan dari luar)
    for (let i = 0; i < 4; i++) expect(await requestPasswordReset(s.deps, "hantu@contoh.com", `8.8.8.${i}`)).toEqual({ ok: true, message: GENERIC_REQUEST_MESSAGE });
  });

  it("IP: permintaan ke-11 dari satu IP ditolak dengan pesan terlalu banyak, apa pun emailnya", async () => {
    const s = setup();
    for (let i = 0; i < 10; i++) await requestPasswordReset(s.deps, `u${i}@contoh.com`, "7.7.7.7");
    expect(await requestPasswordReset(s.deps, "budi@contoh.com", "7.7.7.7")).toEqual({ ok: false, error: IP_LIMITED_MESSAGE });
    expect(await requestPasswordReset(s.deps, "baru@contoh.com", "7.7.7.7")).toEqual({ ok: false, error: IP_LIMITED_MESSAGE });
    expect((await requestPasswordReset(s.deps, "budi@contoh.com", "6.6.6.6")).ok).toBe(true);
  });

  it("jendela rate limit berakhir setelah satu jam", async () => {
    const s = setup();
    for (let i = 0; i < 4; i++) await requestPasswordReset(s.deps, "budi@contoh.com", null);
    s.deps.now = () => new Date("2026-12-19T11:00:01Z");
    await requestPasswordReset(s.deps, "budi@contoh.com", null);
    await s.flush();
    expect(s.mailer.sent).toHaveLength(4); // 3 awal + 1 setelah jendela baru
  });
});

describe("sesi lama setelah password diganti", () => {
  const changed = new Date("2026-12-19T10:00:00Z");
  it("sesi yang terbit sebelum penggantian dicabut, sesudahnya tidak", () => {
    expect(isSessionRevoked(changed.getTime() - 1, changed)).toBe(true);
    expect(isSessionRevoked(changed.getTime() + 1, changed)).toBe(false);
    expect(isSessionRevoked(1, null)).toBe(false);
    expect(isSessionRevoked(undefined, changed)).toBe(true); // fail closed
  });
  const row = (passwordChangedAt: Date | null) => async () => ({ role: "admin", isActive: true, passwordChangedAt });
  it("callback jwt: token lama dinonaktifkan, login baru lolos, token lama tanpa authAt memakai iat", async () => {
    const old = await refreshToken({ id: "u1", authAt: changed.getTime() - 60_000 }, undefined, row(changed));
    expect(old.isActive).toBe(false);
    const fresh = await refreshToken({}, { id: "u1" }, row(changed), changed.getTime() + 5_000);
    expect(fresh.isActive).toBe(true);
    expect(fresh.role).toBe("admin");
    const legacyOld = await refreshToken({ id: "u1", iat: changed.getTime() / 1000 - 10 }, undefined, row(changed));
    expect(legacyOld.isActive).toBe(false);
    const never = await refreshToken({ id: "u1", authAt: 1 }, undefined, row(null));
    expect(never.isActive).toBe(true);
  });
  it("user nonaktif, tidak ada, atau DB gagal: ditolak", async () => {
    expect((await refreshToken({ id: "u" }, undefined, async () => ({ role: "admin", isActive: false, passwordChangedAt: null }))).isActive).toBe(false);
    expect((await refreshToken({ id: "u" }, undefined, async () => undefined)).isActive).toBe(false);
    expect((await refreshToken({ id: "u" }, undefined, async () => { throw new Error("db"); })).isActive).toBe(false);
  });
});

describe("route publik di proxy", () => {
  const authorized = authConfig.callbacks.authorized as (a: { auth: unknown; request: { nextUrl: URL } }) => boolean;
  const check = (path: string, auth: unknown = null) => authorized({ auth, request: { nextUrl: new URL(path, "http://x") } });
  it("hanya tiga route yang terbuka tanpa sesi", () => {
    expect([...PUBLIC_PATHS].sort()).toEqual(["/forgot-password", "/login", "/reset-password"]);
    for (const p of PUBLIC_PATHS) expect(check(p)).toBe(true);
  });
  it("route lain tetap terkunci tanpa sesi, termasuk yang mirip", () => {
    for (const p of ["/", "/history", "/devices", "/employees", "/login/x", "/forgot-password/x", "/reset-passwords", "/reset-password/x", "/forgot-passwordx", "/api/foo"])
      expect(check(p)).toBe(false);
    expect(check("/history", { user: { id: "u" } })).toBe(true);
  });
});

describe("mailer dan konfigurasi", () => {
  it("dev tanpa SMTP memakai konsol, production tanpa SMTP gagal dengan pesan jelas", () => {
    expect(createMailer({ NODE_ENV: "development" })).toBeInstanceOf(ConsoleMailer);
    expect(() => createMailer({ NODE_ENV: "production" })).toThrow(MailConfigError);
    expect(createMailer({ NODE_ENV: "production", SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "465", SMTP_FROM: "A <a@b.c>" })).toBeInstanceOf(SmtpMailer);
    expect(() => createMailer({ NODE_ENV: "production", SMTP_HOST: "smtp.gmail.com" })).toThrow(/SMTP_FROM/);
  });
  it("APP_URL: dari konfigurasi, wajib https di production, tanpa path", () => {
    expect(getAppOrigin({ APP_URL: "https://app.contoh.id/" })).toBe("https://app.contoh.id");
    expect(getAppOrigin({ NODE_ENV: "development" })).toBe("http://localhost:3000");
    expect(() => getAppOrigin({ NODE_ENV: "production" })).toThrow(MailConfigError);
    expect(() => getAppOrigin({ NODE_ENV: "production", APP_URL: "http://app.contoh.id" })).toThrow(/https/);
    expect(() => getAppOrigin({ APP_URL: "bukan url" })).toThrow(MailConfigError);
  });
  it("isi email: tautan, escape HTML, pemberitahuan tanpa token", () => {
    const url = resetUrl("https://a.id", "tok_en-1");
    expect(url).toBe("https://a.id/reset-password?token=tok_en-1");
    const m = resetEmail({ to: "a@b.c", name: "<b>X</b>", url });
    expect(m.html).not.toContain("<b>X</b>");
    expect(m.text).toContain(url);
    expect(m.text).toContain("30 menit");
    const n = passwordChangedEmail({ to: "a@b.c", name: "X" });
    expect(n.text).not.toContain("token");
  });
  it("tidak mencetak apa pun ke konsol saat memakai FakeMailer", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    await new FakeMailer().send({ to: "a", subject: "s", text: "t", html: "h" });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
