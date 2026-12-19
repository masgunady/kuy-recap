// Pengirim email di balik antarmuka. Test memakai FakeMailer; dev tanpa SMTP memakai ConsoleMailer.
import nodemailer from "nodemailer";

export type MailMessage = { to: string; subject: string; text: string; html: string };
export interface Mailer {
  send(msg: MailMessage): Promise<void>;
}

export class FakeMailer implements Mailer {
  sent: MailMessage[] = [];
  async send(msg: MailMessage) {
    this.sent.push(msg);
  }
}

// Hanya untuk development: mencetak isi email (termasuk tautan) ke konsol server.
export class ConsoleMailer implements Mailer {
  async send(msg: MailMessage) {
    console.log(`[mail:dev] Ke: ${msg.to}\n[mail:dev] Subjek: ${msg.subject}\n${msg.text}`);
  }
}

export type SmtpConfig = { host: string; port: number; secure: boolean; user?: string; pass?: string; from: string };

export class SmtpMailer implements Mailer {
  private transport;
  constructor(private cfg: SmtpConfig) {
    this.transport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
      // Tanpa ini nodemailer menunggu ±2 menit bila SMTP tak terjangkau, dan request admin ikut menggantung.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }
  async send(msg: MailMessage) {
    await this.transport.sendMail({ from: this.cfg.from, ...msg });
  }
}

type Env = Record<string, string | undefined>;

export class MailConfigError extends Error {}

/** Baca konfigurasi SMTP dari env. null bila SMTP_HOST kosong. Melempar MailConfigError bila setengah terisi. */
export function readSmtpConfig(env: Env): SmtpConfig | null {
  if (!env.SMTP_HOST?.trim()) return null;
  const port = Number(env.SMTP_PORT ?? 465);
  const missing = [!Number.isInteger(port) && "SMTP_PORT", !env.SMTP_FROM?.trim() && "SMTP_FROM"].filter(Boolean);
  if (missing.length) throw new MailConfigError(`Konfigurasi SMTP tidak lengkap: ${missing.join(", ")}`);
  return {
    host: env.SMTP_HOST.trim(),
    port,
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
    user: env.SMTP_USER?.trim() || undefined,
    pass: env.SMTP_PASS || undefined,
    from: env.SMTP_FROM!.trim(),
  };
}

export function createMailer(env: Env = process.env): Mailer {
  const cfg = readSmtpConfig(env);
  if (cfg) return new SmtpMailer(cfg);
  if (env.NODE_ENV === "production")
    throw new MailConfigError("SMTP belum dikonfigurasi (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).");
  return new ConsoleMailer();
}

/** Origin aplikasi dari konfigurasi, bukan dari header request (host header injection). */
export function getAppOrigin(env: Env = process.env): string {
  const raw = env.APP_URL?.trim();
  if (!raw) {
    if (env.NODE_ENV === "production") throw new MailConfigError("APP_URL belum diatur.");
    return "http://localhost:3000";
  }
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new MailConfigError("APP_URL bukan URL yang valid.");
  }
  if (env.NODE_ENV === "production" && u.protocol !== "https:") throw new MailConfigError("APP_URL harus https di production.");
  return u.origin;
}
