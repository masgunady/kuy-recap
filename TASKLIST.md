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
- [x] Tabel `users`, NextAuth Credentials, role `admin` dan `operator`
- [x] Seed admin pertama, tanpa sign-up publik
- [x] `proxy.ts` untuk redirect, ditambah cek otorisasi di setiap server action
- [x] Rate limit login, cek `is_active` di callback

## Fase 3: CRUD device
- [x] Halaman CRUD device dan line, dengan kolom Site eksplisit
- [x] Deteksi door tak dikenal saat rekap, hanya dari baris yang lolos filter masuk
- [x] Tombol tambah device dari peringatan, lalu hitung ulang tanpa upload ulang
- [x] Hentikan "tak terpetakan dihitung Karawang" (tampilkan sebagai kategori sendiri)

## Fase 4: CRUD karyawan
- [x] Halaman CRUD karyawan pengamanan, nonaktifkan saja (jangan hapus)
- [x] Impor massal CSV/xlsx, dengan laporan duplikat, baris kosong, dan NIK tak dikenal

## Fase 5: History
- [x] Tabel `recaps`, `recap_line_stats`, `recap_unclassified`, `audit_logs`
- [x] Tombol "Simpan ke history" yang eksplisit
- [x] Halaman history: daftar, detail, ekspor, hapus (admin saja)
- [x] Peringatan CSV duplikat lewat hash file

## Fase 6: Forgot password
- [x] Tabel `password_reset_tokens`, token berhash, kedaluwarsa 30–60 menit
- [x] SMTP Google App Password lewat env var (Mailtrap hanya untuk dev)
- [x] Respons generik dan rate limit

## Fase 6b: Manajemen user (admin saja)
- [x] Permission `manage_users` (admin), halaman `/users`, menu "Kelola User" hanya untuk admin
- [x] Daftar user: email, nama, role, status, dibuat oleh, tanggal dibuat, login terakhir (bisa diurutkan)
- [x] Buat akun lewat email undangan (password acak, tautan set password 72 jam, memakai ulang alur token Fase 6)
- [x] Kolom `users.created_by` dan `users.last_login_at` (migrasi 0006)
- [x] Ubah role dan aktif/nonaktif, tanpa hapus permanen
- [x] Pengaman: tidak boleh mengubah diri sendiri, aktor harus admin aktif, baris admin dikunci (serentak aman)
- [x] Admin memicu undangan ulang / reset password user lain (jeda 5 menit, admin tidak melihat password)
- [x] Audit buat akun, ubah role, aktif/nonaktif, kirim undangan/reset (tanpa data sensitif)
- [x] Efek ke sesi: role dan status dibaca ulang dari DB tiap request, tanpa pencabutan sesi untuk perubahan role

## Fase 6c: Shift malam dan perangkat bergerak
- [x] Filter rentang tanggal opsional untuk shift malam lintas tanggal (19/12 22:00 s/d 20/12 02:00); tanpa tanggal perilaku lama
- [x] Tanggal data history mengikuti rentang filter; duplikat memperhitungkan tanggal
- [x] Kolom `devices.is_mobile` (migrasi 0007, Reader Mobile yang ada ditandai), centang di form device
- [x] Line perangkat bergerak dipilih per rekap (panel "Hitung ulang"), tidak mengubah master; tersimpan di audit history
- [x] Form shift malam hanya jam (tanpa input tanggal; jam mulai > jam akhir = lewat tengah malam)
- [x] Popup "Terdeteksi Absensi dengan READER MOBILE" dengan tombol "Tentukan Lokasi" (pilih Line)
- [x] Peringatan baris CSV tidak terbaca: baris FR yang kolom wajibnya (NIK, Door, Side) kosong kini hilang tanpa pesan (ditemukan 2026-12-19: editor CSV membungkus baris berkoma dengan kutip, 17 orang hilang); tampilkan jumlah baris terlewat, tanpa mengubah hitungan `computeRecap`

## Fase 7: Penutupan
- [x] Jalankan hasil Sheets dan DB berdampingan sampai sama (2026-12-19: snapshot, Sheets live, dan DB identik di kedua rentang jam; master DB punya 2 NP pengamanan lebih banyak dari Sheets, tidak memengaruhi sample)
- [x] Hapus `googleapis` dari kode dan dependensi (`lib/google-sheets.ts`, `scripts/migrate-from-sheets.ts`, package.json, pnpm-lock.yaml); tidak ada jalur aplikasi yang membaca Sheets lagi
- [ ] Rotasi atau cabut kredensial service account (dikerjakan user sendiri, lihat checklist di bawah)

### Checklist kredensial Google (dikerjakan user, urut)

Dikerjakan **setelah** Preview Vercel dari branch `fase-7-penutupan` terbukti benar (rekap di `/` jalan tanpa env GOOGLE_*), supaya ada jalan mundur kalau ada yang terlewat.

1. Vercel, project kuy-recap, Settings, Environment Variables: buka Preview untuk branch `fase-7-penutupan`, hapus `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_SHEET_ID` di scope Preview dan Development. Redeploy Preview, jalankan rekap sample 16/12/2026 dan cocokkan dengan ANALYZE.md bagian 6.
2. Setelah Preview benar dan Anda memerintahkan merge ke `main`: tunggu deploy Production selesai, lalu hapus ketiga env yang sama di scope Production. Redeploy Production sekali lagi dan cek `/` berjalan.
3. Google Cloud Console, IAM & Admin, Service Accounts: cari service account yang emailnya sama dengan nilai `GOOGLE_SERVICE_ACCOUNT_EMAIL`. Pastikan tidak dipakai layanan lain (tab "Key" dan log pemakaian).
4. Di service account itu, tab Keys: hapus semua key (terutama key yang private key-nya ada di `GOOGLE_PRIVATE_KEY`). Ini mencabut akses kredensial yang pernah tersimpan di Vercel dan `.env.local`.
5. Disable service account, atau hapus kalau yakin tidak dipakai lagi (hapus bisa dibatalkan 30 hari).
6. Google Sheets (sheet master lama): buka Share, cabut akses email service account tersebut. Sheet boleh disimpan sebagai arsip, jangan dihapus dulu.
7. Google Cloud, APIs & Services: matikan Google Sheets API di project itu bila tidak dipakai.
8. Hapus tiga baris `GOOGLE_*` dari `.env.local` Anda dan dari salinan env lain di mesin/CI (tanpa mencetak isinya). Tidak ada `.env.example` di repo, jadi tidak ada yang perlu diubah di sana.
9. Jika private key pernah tertempel di chat, tiket, atau log, anggap bocor: langkah 4 sudah cukup mencabutnya.
10. Setelah semua selesai, centang item "Rotasi atau cabut kredensial service account" di atas.
- [x] Hapus halaman `/fr` dan `/biostar` (disetujui 2026-12-19)

## Keputusan yang masih menunggu
- [x] Line dan Site perangkat yang dulu `BELUM DITENTUKAN` (sheet sudah diperbarui)
- [ ] Verifikasi kebenaran Line tiap perangkat di sheet dan nama asli `F010`
- [x] Perlakuan `BELUM DITENTUKAN` di Jakarta/Karawang untuk device baru (diputuskan di Fase 3: kategori ketiga)
- [x] Apakah `/fr` dan `/biostar` dihapus (diputuskan 2026-12-19: dihapus)
- [x] Perilaku `READER MOBILE` (diputuskan 2026-12-19: alat absen bergerak, pengganti mesin rusak atau untuk acara; satu nama, satu pemakaian per rekap; Line dipilih per rekap, bawaan Line master)
- [x] Input tanggal untuk shift malam (Fase 6c: rentang lintas tanggal, mis. 19/12/2026 22:00 sampai 20/12/2026 02:00)
- [x] Perlukah tap pulang dipertimbangkan untuk mitigasi bencana (diputuskan 2026-12-19: tidak perlu, rekap tetap hanya tap masuk)
- [x] Penyimpanan CSV mentah dan masa retensi history (diputuskan 2026-12-19: CSV mentah tidak disimpan, hanya agregat dan hash file; retensi tetap hapus manual oleh admin; tinjau ulang bila ada kebutuhan audit)
- [x] Daftar user, role, dan siapa yang membuat akun (Fase 6b: akun hanya dibuat admin)
- [ ] Target deploy
