// Seed akun pertama atau jalur darurat bila semua admin terkunci (tanpa sign-up publik).
// Bila email sudah ada, skrip berhenti kecuali ADMIN_OVERWRITE=true; saat menimpa, password diganti, akun
// diaktifkan, dan semua sesi lama dicabut.
// Env: ADMIN_EMAIL (wajib), ADMIN_NP (opsional, login alternatif), ADMIN_NAME (opsional), ADMIN_ROLE (admin|operator, default admin),
//      ADMIN_PASSWORD (opsional; bila kosong, diminta lewat prompt tersembunyi).
import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline";
import { validatePassword } from "../lib/auth/password-policy";
import { parseNp } from "../lib/users/validation";

config({ path: ".env.local" });

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const w = (rl as unknown as { _writeToOutput: (s: string) => void });
    w._writeToOutput = (s: string) => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error("ADMIN_EMAIL belum diatur");
  const npParsed = parseNp(process.env.ADMIN_NP);
  if (!npParsed.ok) throw new Error(`ADMIN_NP: ${npParsed.error}`);
  const np = npParsed.data;
  const role = process.env.ADMIN_ROLE === "operator" ? "operator" : "admin";
  const name = process.env.ADMIN_NAME?.trim() || "Admin";
  const password = process.env.ADMIN_PASSWORD || (await promptHidden("Password: "));
  const bad = validatePassword(password);
  if (bad) throw new Error(bad);

  const { db, users } = await import("../lib/db");
  const { eq } = await import("drizzle-orm");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing && process.env.ADMIN_OVERWRITE !== "true")
    throw new Error(`User ${email} sudah ada. Set ADMIN_OVERWRITE=true untuk menimpa password/role (jalur darurat).`);
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();
  await db
    .insert(users)
    .values({ email, np, name, role, passwordHash })
    .onConflictDoUpdate({
      target: users.email,
      set: { ...(np ? { np } : {}), name, role, passwordHash, isActive: true, passwordChangedAt: now, updatedAt: now },
    });
  console.log(`User ${email} (${role}) siap.`);
  process.exit(0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
