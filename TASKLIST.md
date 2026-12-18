# TASKLIST — kuy-recap

Turunan dari [ANALYZE.md](ANALYZE.md) bagian 10. Diperbarui 2026-12-18.

## Fase 0: Fondasi
- [x] Aturan Line final (satu orang, satu Line) di [cross-action.ts](app/actions/cross-action.ts)
- [x] Normalisasi nama door (spasi, huruf besar/kecil)
- [x] Baseline baru dihitung ulang (ANALYZE.md bagian 6)
- [x] Pindahkan agregasi ke fungsi murni ([lib/recap.ts](lib/recap.ts))
- [x] Unit test: `checkTimeRange`, `normalizeNik`, normalisasi nama door, agregasi, kasus orang tap lintas Line
- [x] Jadikan baseline bagian 6 sebagai test regresi
- [x] Naikkan `serverActions.bodySizeLimit` di `next.config.ts`
- [x] Validasi tipe dan kolom CSV, ganti `alert()` dengan error di UI
- [x] Jangan telan error Google Sheets (tampilkan error, bukan angka 0)

## Fase 1: Supabase
- [x] Pilih ORM (Drizzle atau Prisma) dan siapkan migrasi
- [x] Skema: `lines`, `devices`, `security_employees`
- [x] Skrip migrasi karyawan (REV (1), sheet BIOSTAR) dan device (sheet PERANGKAT terbaru)
- [x] Kunci device: FR pakai kode `Fnnn`, Biostar pakai nama lokasi tanpa `[nn]` yang dinormalisasi
- [x] Bandingkan hasil DB dengan baseline pada CSV yang sama

## Fase 2: Auth
- [ ] Tabel `users`, NextAuth Credentials, role `admin` dan `operator`
- [ ] Seed admin pertama, tanpa sign-up publik
- [ ] `proxy.ts` untuk redirect, ditambah cek otorisasi di setiap server action
- [ ] Rate limit login, cek `is_active` di callback

## Fase 3: CRUD device
- [ ] Halaman CRUD device dan line, dengan kolom Site eksplisit
- [ ] Deteksi door tak dikenal saat rekap, hanya dari baris yang lolos filter masuk
- [ ] Tombol tambah device dari peringatan, lalu hitung ulang tanpa upload ulang
- [ ] Hentikan "tak terpetakan dihitung Karawang" (tampilkan sebagai kategori sendiri)

## Fase 4: CRUD karyawan
- [ ] Halaman CRUD karyawan pengamanan, nonaktifkan saja (jangan hapus)
- [ ] Impor massal CSV/xlsx, dengan laporan duplikat, baris kosong, dan NIK tak dikenal

## Fase 5: History
- [ ] Tabel `recaps`, `recap_line_stats`, `recap_unclassified`, `audit_logs`
- [ ] Tombol "Simpan ke history" yang eksplisit
- [ ] Halaman history: daftar, detail, ekspor, hapus (admin saja)
- [ ] Peringatan CSV duplikat lewat hash file

## Fase 6: Forgot password
- [ ] Tabel `password_reset_tokens`, token berhash, kedaluwarsa 30–60 menit
- [ ] SMTP Google App Password lewat env var (Mailtrap hanya untuk dev)
- [ ] Respons generik dan rate limit

## Fase 7: Penutupan
- [ ] Jalankan hasil Sheets dan DB berdampingan sampai sama
- [ ] Hapus `googleapis` dan rotasi atau cabut kredensial service account
- [ ] Hapus halaman `/fr` dan `/biostar` (jika disetujui)

## Keputusan yang masih menunggu
- [x] Line dan Site perangkat yang dulu `BELUM DITENTUKAN` (sheet sudah diperbarui)
- [ ] Verifikasi kebenaran Line tiap perangkat di sheet dan nama asli `F010`
- [ ] Perlakuan `BELUM DITENTUKAN` di Jakarta/Karawang untuk device baru (kategori ketiga atau Karawang sementara)
- [ ] Apakah `/fr` dan `/biostar` dihapus
- [ ] Perilaku `READER MOBILE`
- [ ] Input tanggal untuk shift malam
- [ ] Perlukah tap pulang dipertimbangkan untuk mitigasi bencana
- [ ] Penyimpanan CSV mentah dan masa retensi history
- [ ] Daftar user, role, dan siapa yang membuat akun
- [ ] Target deploy
