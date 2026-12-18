// Kebijakan password (murni). Dipakai reset password dan seed admin.
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX_BYTES = 72; // batas bcrypt: lebih dari ini terpotong diam-diam

export function validatePassword(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter.`;
  if (Buffer.byteLength(pw, "utf8") > PASSWORD_MAX_BYTES) return `Password maksimal ${PASSWORD_MAX_BYTES} byte.`;
  return null;
}
