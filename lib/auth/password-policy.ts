// Kebijakan password (murni). Dipakai reset password dan seed admin.
// Hanya berlaku saat password dibuat/diganti; password lama yang sudah tersimpan tetap bisa dipakai login.
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72; // batas bcrypt: lebih dari ini terpotong diam-diam

export const PASSWORD_HINT = `Minimal ${PASSWORD_MIN} karakter, kombinasi huruf, angka, dan simbol.`;

export function validatePassword(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter.`;
  if (Buffer.byteLength(pw, "utf8") > PASSWORD_MAX_BYTES) return `Password maksimal ${PASSWORD_MAX_BYTES} byte.`;
  if (!/\p{L}/u.test(pw) || !/\d/.test(pw) || !/[^\p{L}\d]/u.test(pw))
    return "Password harus mengandung huruf, angka, dan simbol.";
  return null;
}
