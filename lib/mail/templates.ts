// Isi email (Bahasa Indonesia). Murni, mudah diuji.
import type { MailMessage } from "./mailer";
import { INVITE_TOKEN_TTL_MS, RESET_TOKEN_TTL_MS } from "@/lib/auth/reset-token";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const minutes = RESET_TOKEN_TTL_MS / 60000;

export function resetUrl(origin: string, token: string): string {
  return `${origin}/reset-password?token=${encodeURIComponent(token)}`;
}

export function resetEmail(p: { to: string; name: string; url: string }): MailMessage {
  const text = `Halo ${p.name},\n\nKami menerima permintaan untuk mengatur ulang password akun Anda. Buka tautan berikut (berlaku ${minutes} menit, hanya bisa dipakai sekali):\n\n${p.url}\n\nJika Anda tidak meminta ini, abaikan email ini. Password Anda tidak berubah.\n`;
  const html = `<p>Halo ${esc(p.name)},</p><p>Kami menerima permintaan untuk mengatur ulang password akun Anda. Tautan berlaku ${minutes} menit dan hanya bisa dipakai sekali.</p><p><a href="${esc(p.url)}">Atur password baru</a></p><p>Jika tombol tidak berfungsi, salin tautan ini:<br>${esc(p.url)}</p><p>Jika Anda tidak meminta ini, abaikan email ini. Password Anda tidak berubah.</p>`;
  return { to: p.to, subject: "Atur ulang password Anda", text, html };
}

export function passwordChangedEmail(p: { to: string; name: string }): MailMessage {
  const text = `Halo ${p.name},\n\nPassword akun Anda baru saja diganti dan semua sesi login lama telah dikeluarkan. Jika bukan Anda yang melakukannya, segera hubungi admin.\n`;
  const html = `<p>Halo ${esc(p.name)},</p><p>Password akun Anda baru saja diganti dan semua sesi login lama telah dikeluarkan.</p><p>Jika bukan Anda yang melakukannya, segera hubungi admin.</p>`;
  return { to: p.to, subject: "Password Anda telah diganti", text, html };
}

export function inviteEmail(p: { to: string; name: string; url: string }): MailMessage {
  const hours = INVITE_TOKEN_TTL_MS / 3_600_000;
  const text = `Halo ${p.name},\n\nAdmin membuatkan akun untuk Anda. Buka tautan berikut untuk mengatur password, lalu masuk (berlaku ${hours} jam, hanya bisa dipakai sekali):\n\n${p.url}\n\nJika Anda tidak merasa perlu akun ini, abaikan email ini dan hubungi admin.\n`;
  const html = `<p>Halo ${esc(p.name)},</p><p>Admin membuatkan akun untuk Anda. Atur password Anda melalui tautan berikut, lalu masuk. Tautan berlaku ${hours} jam dan hanya bisa dipakai sekali.</p><p><a href="${esc(p.url)}">Atur password</a></p><p>Jika tombol tidak berfungsi, salin tautan ini:<br>${esc(p.url)}</p><p>Jika Anda tidak merasa perlu akun ini, abaikan email ini dan hubungi admin.</p>`;
  return { to: p.to, subject: "Akun Anda sudah dibuat, atur password", text, html };
}
