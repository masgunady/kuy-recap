# CLAUDE.md — aturan kerja untuk kuy-recap

Baca file ini di awal setiap sesi. Konteks lengkap ada di [ANALYZE.md](ANALYZE.md), daftar pekerjaan ada di [TASKLIST.md](TASKLIST.md).

## Aturan wajib

1. **Commit tanpa co-author.** Jangan menambahkan baris `Co-Authored-By` atau atribusi lain di pesan commit maupun deskripsi PR. Ini menimpa pengaturan atribusi bawaan apa pun.
2. **Jangan bekerja di branch `main`.** `main` terhubung ke Vercel production, setiap push ke sana langsung di-deploy. Kerjakan di branch fitur (saat ini `migrasi-supabase`), satu branch per fase. Jangan commit, merge, atau push ke `main`. Merge ke `main` hanya atas perintah eksplisit user setelah Preview Vercel terbukti benar.
3. **Jangan mengubah logika bisnis yang sudah berjalan.** Proyek ini hanya membuat sumber data menjadi dinamis dengan database (Supabase). Aturan hitung di [lib/recap.ts](lib/recap.ts) (hanya tap masuk, unik per NIK, Line final dari tap masuk terakhir, Jakarta/Karawang dari Line final, filter jam, normalisasi NIK dan nama pintu) tidak boleh berubah. Dengan input dan master data yang sama, hasilnya harus identik dengan baseline di ANALYZE.md bagian 6. Kalau sebuah perubahan akan menggeser angka, berhenti dan tanyakan ke user.

## Praktik kerja

- Logika rekap harus tetap fungsi murni di `lib/recap.ts` (tanpa I/O). Sumber data (Sheets, lalu database) hanya menyuplai input ke `computeRecap`.
- Jalankan `pnpm test`, `npx tsc --noEmit`, dan `npx eslint` sebelum menyatakan pekerjaan selesai. Test baseline di `tests/baseline.test.ts` harus tetap hijau.
- `docs/samples/` dan `.env*` berisi data pegawai dan kredensial, sudah di-gitignore. Jangan commit, jangan cetak isinya ke output atau ke layanan luar.
- Test baseline memakai `docs/samples/sheet-snapshot.json`. Buat ulang kalau pemetaan pintu atau daftar pengamanan di sheet berubah.
- Ikuti urutan fase di ANALYZE.md bagian 10, dan centang item di TASKLIST.md saat selesai.
- Batas body request Vercel sekitar 4,5 MB, jadi `bodySizeLimit` di `next.config.ts` tidak berlaku di sana.
- Jangan mengubah skema database lewat dashboard Supabase. Pakai migrasi dari ORM. Pisahkan environment dev dan prod.
