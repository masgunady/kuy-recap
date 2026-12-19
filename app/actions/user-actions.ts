"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { issueResetToken } from "@/lib/auth/reset-queries";
import { createMailer, getAppOrigin } from "@/lib/mail/mailer";
import { createUserFlow, sendAccessEmailFlow, DUPLICATE_NP_MESSAGE, EMAIL_FAILED_NOTE, type AccessDeps } from "@/lib/users/admin-flow";
import {
  applyUserChange,
  createUserWithInvite,
  findAccessTarget,
  lastTokenIssuedAt,
  setUserNp,
  writeAdminAudit,
  type UserChange,
} from "@/lib/users/queries";
import { RULE_MESSAGES } from "@/lib/users/rules";
import { parseActiveFlag, parseCreateUserInput, parseNp, parseRole, parseUserId } from "@/lib/users/validation";

// Semua action di file ini memanggil requireAccess("manage_users") di baris pertama (hanya admin).
export type ActionResult<T = undefined> = { ok: true; data?: T; notice?: string } | { ok: false; error: string };

const DB_ERROR = "Gagal menyimpan ke database. Coba lagi.";
const mailDeps = {
  mailer: () => createMailer(),
  origin: () => getAppOrigin(),
  log: (m: string) => console.error(m),
};

async function guard(): Promise<{ ok: true; actorId: string } | { ok: false; error: string }> {
  const access = await requireAccess("manage_users");
  return access.ok ? { ok: true, actorId: access.userId } : { ok: false, error: denialMessage(access) };
}

export async function createUserAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseCreateUserInput(raw);
  if (!p.ok) return p;
  try {
    const r = await createUserFlow(
      { ...mailDeps, hash: (pw) => bcrypt.hash(pw, 12), createUser: (a) => createUserWithInvite(db, a) },
      g.actorId,
      p.data,
    );
    if (!r.ok) return r;
    revalidatePath("/users");
    return { ok: true, data: { id: r.data.id }, notice: r.data.emailSent ? undefined : `Akun dibuat. ${EMAIL_FAILED_NOTE}` };
  } catch (e) {
    console.error("Buat user gagal:", e instanceof Error ? e.name : "error");
    return { ok: false, error: DB_ERROR };
  }
}

async function change(targetRaw: unknown, build: () => ReturnType<typeof parseRole> | ReturnType<typeof parseActiveFlag>, kind: "role" | "active"): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const id = parseUserId(targetRaw);
  if (!id.ok) return id;
  const v = build();
  if (!v.ok) return v;
  const c: UserChange = kind === "role" ? { kind, role: v.data as "admin" | "operator" } : { kind, isActive: v.data as boolean };
  try {
    const r = await applyUserChange(db, { actorId: g.actorId, targetId: id.data, change: c, now: new Date() });
    if (!r.ok) return { ok: false, error: RULE_MESSAGES[r.reason] };
    revalidatePath("/users");
    return { ok: true };
  } catch (e) {
    console.error("Ubah user gagal:", e instanceof Error ? e.name : "error");
    return { ok: false, error: DB_ERROR };
  }
}

export async function setUserRoleAction(id: unknown, role: unknown): Promise<ActionResult> {
  return change(id, () => parseRole(role), "role");
}

export async function setUserActiveAction(id: unknown, isActive: unknown): Promise<ActionResult> {
  return change(id, () => parseActiveFlag(isActive), "active");
}

export async function sendUserAccessEmailAction(id: unknown): Promise<ActionResult<{ kind: "invite" | "reset" }>> {
  const g = await guard();
  if (!g.ok) return g;
  const target = parseUserId(id);
  if (!target.ok) return target;
  const deps: AccessDeps = {
    ...mailDeps,
    findTarget: (i) => findAccessTarget(db, i),
    lastIssuedAt: (i) => lastTokenIssuedAt(db, i),
    issueToken: (u, h, now, ttl) => issueResetToken(db, u, h, now, ttl),
    audit: (a) => writeAdminAudit(db, a),
  };
  try {
    const r = await sendAccessEmailFlow(deps, g.actorId, target.data);
    if (!r.ok) return r;
    revalidatePath("/users");
    return { ok: true, data: { kind: r.data.kind }, notice: r.data.emailSent ? undefined : EMAIL_FAILED_NOTE };
  } catch (e) {
    console.error("Kirim tautan user gagal:", e instanceof Error ? e.name : "error");
    return { ok: false, error: DB_ERROR };
  }
}

export async function setUserNpAction(id: unknown, np: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const target = parseUserId(id);
  if (!target.ok) return target;
  const n = parseNp(np);
  if (!n.ok) return n;
  try {
    const r = await setUserNp(db, { actorId: g.actorId, targetId: target.data, np: n.data, now: new Date() });
    if (!r.ok) return { ok: false, error: r.reason === "duplicate_np" ? DUPLICATE_NP_MESSAGE : RULE_MESSAGES.target_missing };
    revalidatePath("/users");
    return { ok: true };
  } catch (e) {
    console.error("Ubah NP gagal:", e instanceof Error ? e.name : "error");
    return { ok: false, error: DB_ERROR };
  }
}
