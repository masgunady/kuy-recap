// Seed akun pertama (tanpa sign-up publik). Idempotent: bila email sudah ada, hanya password/role yang diperbarui.
// Env: ADMIN_EMAIL (wajib), ADMIN_NAME (opsional), ADMIN_ROLE (admin|operator, default admin),
//      ADMIN_PASSWORD (opsional; bila kosong, diminta lewat prompt tersembunyi).
import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline";
import { validatePassword } from "../lib/auth/password-policy";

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
  const role = process.env.ADMIN_ROLE === "operator" ? "operator" : "admin";
  const name = process.env.ADMIN_NAME?.trim() || "Admin";
  const password = process.env.ADMIN_PASSWORD || (await promptHidden("Password: "));
  const bad = validatePassword(password);
  if (bad) throw new Error(bad);

  const { db, users } = await import("../lib/db");
  const passwordHash = await bcrypt.hash(password, 12);
  await db
    .insert(users)
    .values({ email, name, role, passwordHash })
    .onConflictDoUpdate({ target: users.email, set: { name, role, passwordHash, isActive: true } });
  console.log(`User ${email} (${role}) siap.`);
  process.exit(0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
