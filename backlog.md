# Backlog

Pekerjaan yang sudah dibahas tetapi belum dijadwalkan. Belum masuk TASKLIST.md.

## Peta prefix NIK dinamis (usulan fase 4b)

Dicatat: 2026-12-18. Status: belum dikerjakan, menunggu keputusan.

### Masalah
Pemetaan prefix huruf ke angka di [lib/nik-normalizer.ts](lib/nik-normalizer.ts) masih hardcode (AC→25, Q→90, R→970, M→60, U→98, G→40, H→80, I→85, J→95, K→96, P→94, B→20, N→99, T→26, A→27).

- `normalizeNik` dipakai di rekap (`lib/recap.ts`, untuk NIK di CSV FR dan Biostar), impor karyawan, dan form karyawan. Karena itu NIK berhuruf yang ada di **CSV absensi** dinormalisasi, lalu dicocokkan dengan kolom `nik` di DB. Daftar karyawan hasil migrasi sudah berisi NP angka, jadi `np_asli` di DB umumnya sama dengan `nik`.
- Prefix baru (misalnya `Z99`) tidak dikenali dan tetap `Z99`. Orang itu diam-diam tidak terhitung Pengamanan, tanpa peringatan.
- Menambah prefix butuh deploy ulang.
- Pencocokan memakai `startsWith` dan bergantung pada urutan peta. Prefix yang tumpang tindih (misalnya `AB` di samping `A`) bisa salah cocok.
- Peta ini bagian dari logika rekap. Mengubah isinya tidak boleh menggeser angka baseline tanpa persetujuan (aturan 3 di CLAUDE.md).

### Usulan: opsi C (tabel di DB + peringatan di rekap)
1. **Tabel `nik_prefixes`**: prefix, angka pengganti, is_active. Migrasi Drizzle, di-seed dengan 15 prefix di atas.
2. **Halaman kelola prefix** untuk admin (permission baru atau `manage_employees`), dengan pola yang sama seperti Line dan Device. Nonaktifkan, jangan hapus.
3. **Rekap memuat peta dari DB** dan meneruskannya ke `computeRecap` sebagai input, seperti `doorToLine`. `computeRecap` tetap fungsi murni tanpa I/O. Awalan diurutkan dari yang terpanjang, supaya `AC` menang atas `A`.
4. **Peringatan di rekap**: "NIK berformat tak dikenal di CSV: Z99 (3 baris)", dengan tombol tambah prefix langsung dari peringatan (seperti device tak terdata).
5. **Test**: baseline tetap identik (121 dan 128), prefix terpanjang menang, prefix nonaktif tidak dipakai, otorisasi action, dan query terhadap DB.

Alternatif yang lebih kecil:
- **A saja**: tabel dan halaman kelola, tanpa peringatan.
- **B saja**: peringatan tanpa tabel, peta tetap di kode.

### Hal yang perlu diputuskan
1. **Angka pengganti untuk prefix baru** (misalnya `Z` menjadi berapa). Hanya Anda atau bagian SDM yang tahu. Aplikasi tidak bisa menebaknya.
2. **Dari mana huruf NP baru muncul?** Kalau hanya di daftar karyawan, cukup form dan impor. Kalau mesin absensi (FR/Biostar) yang mengeluarkan huruf di CSV, rekap yang harus dinamis.
3. **Boleh mengubah atau hanya menonaktifkan prefix lama?** Mengubah angka prefix yang sudah dipakai menggeser hasil rekap lama. Saran: hanya nonaktifkan, angka tidak boleh diubah.
4. **Fase mana?** Fase kecil sendiri (4b) di branch baru, atau digabung dengan fase lain.
5. **Opsi yang dipilih**: A, B, atau C.

## Sisa Fase 5 history

Dicatat: 2026-12-19.

- **Retensi history**: sekarang hapus manual oleh admin. Tinjau ulang (penghapusan otomatis) bila suatu saat daftar orang ikut disimpan.
- **Halaman audit log**: tabel `audit_logs` terisi (simpan, simpan duplikat, hapus, ekspor) tetapi belum ada halamannya.
- **Perbandingan dua rekap** berdampingan: sengaja tidak dikerjakan di Fase 5.
- **Tanggal untuk shift malam** (ANALYZE 11 poin 6): tanggal data diambil dari CSV (terawal sampai terakhir) dan bisa diubah di dialog simpan. Belum ada input khusus shift.
- **Ekspor CSV** (selain xlsx) dan **hapus dari halaman detail**: belum ada.
