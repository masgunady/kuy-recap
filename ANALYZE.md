# ANALYZE — kuy-recap (RiCap Cross-System)

Dokumen ini merangkum analisis aplikasi, hasil verifikasi terhadap data nyata, rencana migrasi ke Supabase, review rencana, dan keputusan yang sudah disepakati. Isinya mengikuti urutan: konteks → alur → aturan bisnis → temuan data → risiko → baseline → rencana → review → keputusan desain → urutan kerja → pertanyaan terbuka.

---

## 1. Konteks bisnis

Aplikasi merekap kehadiran pegawai (hanya **masuk**) dari dua mesin absensi, lalu menyajikan jumlah total, jumlah Divisi Pengamanan, pembagian Jakarta/Karawang, dan jumlah per Line.

| Istilah | Arti |
|---|---|
| **FR** (Face Recognition) | Mesin absen wajah. Perangkat lunaknya Genetec. Menerima NP yang mengandung huruf (contoh `R169`) |
| **Biostar** | Mesin absen tap kartu. Hanya menerima NP angka, sehingga huruf pada NP diganti kode angka (contoh `Q211` menjadi `90211`) |
| **Morpho** | Aplikasi data karyawan. NP di sini bisa berhuruf |
| **NP** | Nomor pegawai. Di kode disebut NIK |
| **Line** | Area operasional (LINI A, LINI B, MAKO, dan seterusnya) tempat perangkat berada |
| **Device / Door** | Satu perangkat absen. Nama door di CSV menjadi kunci pemetaan ke Line |

**Ruang lingkup:** hanya halaman `/` (Cross System). Halaman `/fr` dan `/biostar` adalah sisa kesalahpahaman logika bisnis. Penyempurnaannya ada di `/`. Keduanya sudah dihapus di Fase 7 (2026-12-19).

Proses bisnis di `/` sudah **final dan berjalan**. Migrasi tidak boleh mengubah angka hasilnya, kecuali koreksi yang dijelaskan di bagian 3 (Line final), 4.4, 4.5, 5 dan 7.

---

## 2. Alur aplikasi saat ini

Stack saat ini (setelah Fase 7): Next.js 16 (App Router), React 19, Tailwind/shadcn, `papaparse`, Postgres (Supabase) dengan Drizzle, NextAuth. `googleapis` sudah dihapus; master data (device, Line, karyawan pengamanan) dari database, input rekap dari CSV yang di-upload user.

Bagian 2 sampai 5 di bawah menggambarkan aplikasi lama (sebelum migrasi) dan dipertahankan sebagai catatan sejarah: waktu itu tidak ada database dan sumber data adalah CSV plus Google Sheets (service account, read-only).

Alur di halaman `/` ([page.tsx](app/(dashboard)/page.tsx)):

1. User upload **CSV FR** dan **CSV Biostar**, lalu mengatur rentang jam (default 00:00–23:59).
2. Klik **Proses Rekap Waktu**. File dikirim lewat `FormData` ke server action `processCombinedCsv` ([cross-action.ts](app/actions/cross-action.ts)).
3. (Aplikasi lama) Server membaca Google Sheets (`lib/google-sheets.ts`, sudah dihapus di Fase 7; kini master dari DB lewat [recap-run.ts](lib/recap-run.ts)):
   - sheet `BIOSTAR`, kolom A: daftar NP personel pengamanan (header `NP` dibuang)
   - sheet `PERANGKAT`, kolom A:B: pemetaan door ke Line
4. Parse CSV FR (dengan header), parse CSV Biostar (tanpa header, berdasarkan indeks kolom).
5. Tiap baris yang lolos filter (bagian 3) dimasukkan ke agregasi berbasis `Set` NIK.
6. Hasil dikembalikan ke client dan ditampilkan sebagai dua kartu (Total Pegawai In dan Divisi Pengamanan, masing-masing dengan Jakarta dan Karawang) serta tabel per Line. **Hasil tidak disimpan**, hilang saat halaman di-refresh.

---

## 3. Aturan bisnis (terverifikasi terhadap kode dan data)

| Aturan | Detail |
|---|---|
| **Hanya masuk** | FR: `Side == "Reader - In"` dan NIK terisi. Biostar: status `Verify Success` atau `Verify Success(Card Only)`, **dan** kolom arah = `masuk` (tidak peduli huruf besar/kecil), dan NIK terisi |
| **Perangkat pulang tidak ikut rekap** | Bukan karena namanya mengandung "PULANG/OUT", tetapi karena arahnya `pulang`. Pada sample, 1.308 baris `masuk` Biostar **tidak ada satu pun** dari door berlabel PULANG/OUT. Kalau suatu door berlabel PULANG mengirim baris `masuk`, ia akan terhitung |
| **Orang unik** | Dihitung unik per NIK (bukan jumlah tap). Setiap orang dihitung **tepat satu kali** di semua kategori (total, Jakarta, Karawang, per Line, Pengamanan), lihat "Line final" di bawah |
| **Line final** | Line dari **tap masuk terakhir** orang itu (FR dan Biostar digabung dan dibandingkan menurut waktu). Jika waktunya sama persis, FR menang, lalu nama Line sebagai pemutus. Alasan: tujuan rekap per Line adalah mengetahui berapa orang berada di gedung/Line itu (termasuk untuk mitigasi bencana), sehingga orang yang mampir lalu absen lagi di Line kerjanya tidak boleh terhitung di dua tempat |
| **Normalisasi NIK** | Prefix huruf diubah ke angka lewat `prefixMap` di [nik-normalizer.ts](lib/nik-normalizer.ts) (`AC→25`, `Q→90`, `R→970`, dan seterusnya). Diterapkan pada NIK di CSV **dan** daftar master, sehingga NP berhuruf dari FR cocok dengan NP angka dari Biostar. NIK berawalan huruf yang tidak ada di `prefixMap` tidak berubah |
| **Jakarta vs Karawang** | Ditentukan dari **Line final**. Jika nama Line mengandung "JAKARTA" maka Jakarta. **Selain itu Karawang**, termasuk Line yang belum terklasifikasi. Akibatnya Jakarta + Karawang selalu sama dengan Total, dan jumlah semua Line juga sama dengan Total |
| **Pengamanan** | NIK ada di daftar master (sheet `BIOSTAR`) |
| **Rentang jam** | Hanya jam yang dibandingkan sebagai `HH:MM` (detik diabaikan, batas akhir inklusif). Jika start > end dianggap shift malam (OR). **Tanggal tidak difilter** |
| **Pemetaan door** | Pencocokan **persis** nama door ke sheet `PERANGKAT`. Door tak dikenal menjadi "Belum Terklasifikasi" |

---

## 4. Data sample dan temuannya

File sample berada di `docs/samples/` dan sudah di-`.gitignore` karena berisi data pegawai asli. Data hari yang diperiksa: **16/12/2026**.

### 4.1 CSV absensi

| | FR (Genetec) | Biostar |
|---|---|---|
| Baris | 1.731 (1.699 In, 32 Out) | 3.052 baris, 6 kolom, tanpa header |
| Format timestamp | `16/12/2026 00:04:39` (hari/bulan/tahun) | `2026-12-16 00:00:04` |
| Kolom penting | `NIK (Cardholder)`, `Event timestamp`, `Door`, `Side` | `[0]` waktu, `[1]` door, `[2]` status, `[3]` arah, `[4]` NIK |
| Baris dihitung | 1.699 | sekitar 1.308 (masuk, status Verify Success) |
| Nama door | `FR-UTAS UTARA LANTAI 1A (F031)`: ada kode `Fnnn` | `[08] UTAS DEPAN VERBASAR`: awalan `[nn]` + lokasi |

Catatan: arah Biostar muncul dalam variasi `Masuk`, `Pulang`, `PULANG`, kosong. Kolom `Event` FR tidak diperiksa aplikasi (di sample semuanya `Access granted`).

### 4.2 Daftar perangkat

Sheet `PERANGKAT` di export lama **usang**. Dengan sheet itu, CSV hari ini punya **25 door tak terpetakan**: 5 door FR dan 20 door Biostar. Semuanya jatuh ke Karawang lewat "Belum Terklasifikasi".

Sumber terbaru `daftar-perangkat terbaru.xlsx` (checklist presensi) berisi 47 perangkat Biostar (No 0–46, Device ID, Lokasi, IP) dan 32 perangkat FR (F001–F032, Lokasi, IP). **Tidak ada kolom Line dan Site.**

Fakta penting:

- Awalan `[nn]` di CSV Biostar sama dengan kolom **No** di daftar terbaru. Penomoran ini bisa bergeser lagi (di sheet lama `HARWAT` bernomor 29, sekarang 25), jadi **jangan dijadikan kunci tunggal**.
- Kode `(Fnnn)` di nama door FR stabil dan sama dengan kode di daftar.
- Ada perbedaan ejaan antar sumber, contoh `JAKARTA DEPJUL 2` (CSV) vs `JAKARTA DEP JUL 2` (daftar), dan spasi ganda (`LT.1  A`).
- Daftar memuat perangkat **pulang** (`UTAS PULANG UTARA A`, dan seterusnya) dan `READER MOBILE`. `READER MOBILE` tidak muncul di CSV sample, jadi perilakunya belum diketahui.

Hasil penggabungan: [perangkat-gabungan.xlsx](docs/samples/perangkat-gabungan.xlsx) berisi 84 perangkat.

| Sumber | Jumlah | LINE |
|---|---|---|
| Ada di export lama dan daftar baru | 57 | dari export lama |
| Hanya di daftar baru | 22 | `BELUM DITENTUKAN` |
| Hanya di export lama (kemungkinan sudah dilepas) | 5 | dari export lama |

Dari 22 `BELUM DITENTUKAN`, yang perlu ditentukan manusia: `F001`, `F010`, `F029`–`F032`, dan `[44] REGISTRASI JAKARTA`. Sisanya perangkat pulang dan `READER MOBILE`. Nama `FR-UGAM-PRODUKSI-3 (F010)` hanya perkiraan karena belum pernah muncul di CSV.

### 4.3 Daftar karyawan pengamanan

File sumber: `Daftar Div Pam K3L - REV (1).xlsx`, sheet `MORPHO`, `BIOSTAR`, `GENETEC`. Ketiganya **identik: 291 NP unik**, tanpa duplikat. Satu tabel `security_employees` cukup. Kolom sumber: NP, Nama, Jabatan, Kode Unit, Unit Kerja, Departemen. Ada baris kosong di akhir sheet, dan itu harus diabaikan saat impor.

Export lama (`export google spreadsheet BASE-DIV-PAM.xlsx`) **usang dan salah**: satu karyawan punya NP berbeda di sheet MORPHO dan BIOSTAR, dan ada NP bernotasi ilmiah (`2.60000392E8`) hasil ekspor Excel. Jangan dipakai sebagai sumber migrasi.

Pada CSV sample, daftar baru memberi **128** personel pengamanan hadir (tanpa filter jam: 13 dari FR, 117 dari Biostar).

### 4.4 Bukti dari hasil aplikasi nyata

Hasil aplikasi nyata dibandingkan dengan simulasi ulang logika (rentang 06:00–10:59, daftar karyawan REV (1), perangkat gabungan). Semua angka cocok kecuali dua baris, dan selisihnya terjelaskan:

- Pada aplikasi nyata, **LINI A = 300** dan **Belum Terklasifikasi = 185**. Simulasi dengan semua pintu terpetakan menghasilkan LINI A = 475.
- Hanya satu kombinasi pintu tak terpetakan yang menghasilkan 300 dan 185 sekaligus: `[10] UTAS UTARA LT.1 UJUNG  B`, `[09] UTAS UTARA LT.1 UJUNG  A`, `[05] UTAS SELATAN LT.1  A`. Ketiganya punya **spasi ganda**. Dugaannya spasi ganda berubah jadi spasi tunggal saat file diimpor ke Google Sheets (belum dicek langsung di sheet). Pencocokan persis lalu gagal.
- Total, Jakarta, Karawang, dan Pengamanan **tidak terpengaruh**, karena pintu itu memang bukan Jakarta. Yang meleset hanya tabel per Line.

Kesimpulan: logika aplikasi sudah dipahami dengan benar, dan pencocokan nama door **wajib menormalisasi spasi**.

### 4.5 Selisih jumlah per Line dengan Total (diperbaiki)

Di aplikasi production, jumlah semua Line = **1.853** sedangkan kartu Total Pegawai In = **1.850** (selisih 3). Penyebabnya bukan galat hitung: Total memakai satu set NIK global, sedangkan tiap Line punya set sendiri, sehingga orang yang tap di dua Line terhitung di keduanya.

Diverifikasi pada sample 16/12/2026 (Total 1.853, jumlah per Line 1.856, selisih 3 juga). Tiga orang yang tap di dua Line:

| NP | Riwayat tap masuk | Line final |
|---|---|---|
| 6901 | 06:59 SDM (Biostar), 07:28 LINI A (Biostar dan FR) | LINI A |
| 7223 | 07:43 MAKO (Biostar), 07:49 LINI A (FR) | LINI A |
| 7048 | 07:28 PUSYANTEK (Biostar, 2x), 07:39 WTP (Biostar, 2x) | WTP |

Ketiganya tap yang sah (berpindah area), bukan data rusak. Setelah aturan Line final: jumlah per Line = Total = 1.853; SDM 193 menjadi 192, PUSYANTEK 20 menjadi 19, MAKO 112 menjadi 111. Tidak ada door "Belum Terklasifikasi" pada sample ini.

Implementasi: [cross-action.ts](app/actions/cross-action.ts) (tap dikumpulkan per NIK lalu diurutkan; format waktu FR `dd/mm/yyyy` dan Biostar `yyyy-mm-dd` diparse ke satu kunci) dan [page.tsx](app/(dashboard)/page.tsx) (panel daftar orang yang tap di lebih dari satu Line).

---

## 5. Temuan dan risiko pada aplikasi saat ini

Urut dari yang paling berdampak.

| # | Temuan | Dampak |
|---|---|---|
| 1 | Pemetaan door dibaca dari sheet dan dicocokkan persis. Door baru atau nama berbeda spasi gagal terpetakan | Angka per Line meleset (terbukti di 4.4), dan hasilnya tidak memberi peringatan apa pun |
| 2 | Door tak terpetakan dihitung sebagai **Karawang** (`isJakarta ? Jakarta : Karawang`) | Angka Karawang menggelembung bila ada device baru. **Ini akar masalah "device baru tidak terdata"** |
| 3 | `getSecurityNiks` mengembalikan `undefined` saat error dan `getDoorMapping` mengembalikan `{}`. Error ditelan | Jika Google Sheets gagal diakses, Pengamanan menjadi 0 dan semua door "Belum Terklasifikasi", **tanpa peringatan** |
| 4 | `next.config.ts` kosong, batas body server action default **1 MB** | CSV besar gagal di-upload dengan error tidak jelas |
| 5 | Tidak ada filter tanggal | Untuk shift malam, CSV multi-hari tercampur |
| 6 | ~~Set unik per kategori~~ **Sudah diperbaiki**: orang dihitung hanya di Line final (tap terakhir). Lihat 4.5 | Dulu Jakarta + Karawang dan jumlah per Line bisa melebihi Total (satu orang tap di dua area) |
| 7 | Parse Biostar berdasarkan indeks kolom, baris dengan format waktu rusak diloloskan, error ditampilkan lewat `alert()`, Sheets dibaca ulang setiap proses | Rapuh dan sulit di-debug |
| 8 | Tidak ada autentikasi dan tidak ada test | Siapa pun yang tahu URL bisa memakai aplikasi. Refactor berisiko tanpa jaring pengaman |

---

## 6. Baseline untuk pengujian

Dihitung ulang pada 2026-12-18 dengan aturan **Line final**, menjalankan logika [cross-action.ts](app/actions/cross-action.ts) terhadap sheet Google yang sudah diperbarui (291 NP pengamanan, 84 pemetaan pintu) dan CSV sample 16/12/2026 (`docs/samples/absensi-fr.csv` dan `absensi-biostar.csv`). Semua pintu di CSV terpetakan: tidak ada "Belum Terklasifikasi" dan tidak ada "BELUM DITENTUKAN".

| | 06:00–10:59 | 00:00–23:59 |
|---|---|---|
| Total | 1.822 | 1.853 |
| Jakarta / Karawang | 258 / 1.564 | 268 / 1.585 |
| Pengamanan (Jakarta / Karawang) | 121 (10 / 111) | 128 (10 / 118) |
| LINI A | 480 | 482 |
| LINI B | 228 | 229 |
| SDM | 190 | 192 |
| TASGANU | 159 | 159 |
| PITA CUKAI | 143 | 143 |
| UGAM | 120 | 120 |
| MAKO | 104 | 111 |
| DAFASUM | 59 | 68 |
| UTILITAS | 32 | 32 |
| PUSYANTEK | 19 | 19 |
| BML | 19 | 19 |
| WTP | 6 | 6 |
| LSP | 5 | 5 |
| JAKARTA | 258 | 268 |
| Belum Terklasifikasi | 0 | 0 |
| Jumlah semua Line | 1.822 | 1.853 |

Orang yang tap di lebih dari satu Line pada sample ini: `6901` (SDM lalu LINI A) dan `7223` (MAKO lalu LINI A) di kedua rentang, serta `7048` (PUSYANTEK lalu WTP) hanya pada rentang 06:00–10:59. Semuanya dihitung sekali di Line final.

Perbedaan terhadap baseline lama (aturan set unik per Line, perangkat gabungan): Total, Jakarta/Karawang, dan Pengamanan pada 06:00–10:59 sama. Per Line bergeser karena tiga orang di atas dan karena perangkat yang sudah ditentukan Line-nya (dulu sekitar 127 orang masuk `BELUM DITENTUKAN`, kini kategori itu kosong pada sample). Angka ini bergantung pada isi sheet pada tanggal di atas. Jika sheet berubah, jalankan ulang sebelum dipakai sebagai acuan.

Aturan uji untuk aplikasi baru: dengan input dan master data yang sama, hasilnya **harus identik**. Selisih yang sah terhadap aplikasi lama hanya dua: (a) LINI A 300 menjadi 475 dan Belum Terklasifikasi 185 menjadi 0, karena pencocokan nama sudah menormalisasi spasi; (b) pergeseran 1 per orang yang tap di lebih dari satu Line, karena aturan Line final (bagian 3 dan 4.5). Selain itu hasilnya harus identik dengan tabel di atas.

---

## 7. Masalah dan rencana

**Masalah:**

- Data pokok ada di spreadsheet. Karyawan pengamanan baru harus ditambahkan manual di sheet.
- Ada device absensi baru yang tidak terdata, sehingga rekap meleset (bagian 4.4 dan 5).

**Rencana:**

1. Migrasi dari spreadsheet ke Supabase (database).
2. Membuat semuanya dinamis:
   - a. CRUD device absensi
   - b. CRUD karyawan divisi pengamanan
   - c. Menyimpan hasil rekap sebagai history
   - d. Login dengan NextAuth, termasuk forgot password, dengan SMTP (Google App Password)

---

## 8. Review rencana: yang sudah tepat dan yang masih kurang

Rencana sudah mengarah benar. Celah yang ditemukan, dengan **[KRITIS]** untuk yang berisiko tinggi.

### 8.1 CRUD device saja tidak menyelesaikan masalah device baru **[KRITIS]**

User tetap tidak tahu ada device baru sampai angkanya terlanjur salah. Yang perlu ditambahkan:

- **Deteksi saat proses rekap.** Setelah parse CSV, kumpulkan door yang tidak ada di tabel device. Tampilkan peringatan: "N perangkat belum terdata: X, Y (jumlah tap, jumlah orang)".
- **Tambah device langsung dari peringatan.** User memilih Line, lalu rekap dihitung ulang dari file yang sama tanpa upload ulang.
- **Peringatan hanya dari baris yang lolos filter masuk.** Kalau tidak, perangkat pulang (sekitar 15 perangkat) memunculkan peringatan palsu setiap rekap.
- **Hentikan "tak terpetakan dihitung Karawang"** (lihat 9.3).
- **Normalisasi nama saat pencocokan** (lihat 9.1).

### 8.2 Model data

| Tabel | Kolom utama | Catatan |
|---|---|---|
| `users` | id, email (unik), password_hash, name, role, is_active | Role minimal `admin` dan `operator` |
| `password_reset_tokens` | id, user_id, token_hash, expires_at, used_at | Token disimpan sebagai hash |
| `lines` | id, name, site (`JAKARTA` / `KARAWANG` / belum ditentukan) | Site menjadi **kolom eksplisit**, bukan deteksi substring "JAKARTA" |
| `devices` | id, source (`FR`/`BIOSTAR`), door_name, door_key (ternormalisasi), device_code (`Fnnn` atau nomor Biostar), device_id, ip, line_id, is_active | Kunci unik: (source, door_key). Line default `BELUM DITENTUKAN` |
| `security_employees` | id, nik (ternormalisasi, unik), np_asli, nama, jabatan, kode_unit, unit_kerja, departemen, is_active | Nonaktifkan, jangan hapus. Baris kosong diabaikan saat impor |
| `recaps` | id, created_by, created_at, report_date, start_time, end_time, nama file, hash file, total, jakarta, karawang, pengamanan (total, jakarta, karawang) | **Snapshot**, tidak dihitung ulang dari master |
| `recap_line_stats` | recap_id, nama line (disalin), site, total | Nama Line disalin sebagai snapshot |
| `recap_unclassified` | recap_id, door_name, source, jumlah tap, jumlah orang | Jejak device yang belum terdata saat rekap |
| `recap_attendees` (opsional) | recap_id, nik, line, is_security | Untuk drill-down dan audit |
| `audit_logs` | user_id, action, entity, before/after, created_at | Siapa mengubah device atau karyawan |

Alasan snapshot: history harus tetap sama walau device dipindah Line atau karyawan dinonaktifkan.

### 8.3 Autentikasi dan forgot password

- NextAuth (Auth.js) dengan Credentials provider **tidak punya forgot password bawaan**. Flow dibuat sendiri: request reset, token acak sekali pakai (simpan hash), kedaluwarsa 30–60 menit, halaman set password, token dihapus setelah dipakai.
- Credentials provider memakai session JWT. Cek `is_active` di callback agar user yang dinonaktifkan tidak bertahan.
- **Tanpa sign-up publik.** Admin membuat akun, admin pertama lewat seed.
- Hash password dengan `argon2` atau `bcrypt`. Respons forgot password **generik** (email tidak bisa ditebak). Beri **rate limit** pada login dan forgot password.
- **Otorisasi dicek di setiap server action**, bukan hanya di proxy. Next.js 16 menamai middleware menjadi `proxy.ts`. Proxy untuk redirect, bukan satu-satunya pagar.
- CRUD device dan karyawan hanya untuk `admin`. `operator` boleh merekap dan melihat history.

### 8.4 SMTP

- **Mailtrap gratis hanya sandbox** (email tidak sampai ke penerima asli). Pakai hanya untuk development.
- **Production: SMTP Google dengan App Password.** Syaratnya verifikasi 2 langkah aktif, host `smtp.gmail.com`, port 465 (SSL) atau 587 (STARTTLS). Kuota akun pribadi sekitar 500 email per hari, cukup untuk aplikasi internal. Pakai akun khusus aplikasi (atau Google Workspace), bukan akun pribadi.
- Kredensial SMTP lewat environment variable agar bisa diganti tanpa mengubah kode.

### 8.5 Supabase

- Autentikasi memakai NextAuth, jadi Supabase dipakai sebagai Postgres biasa dan semua akses lewat **server**. Jangan expose service role key ke browser. Aktifkan RLS sebagai pengaman bila anon key bocor.
- Pilih satu ORM (Drizzle atau Prisma) dan pakai migrasi bawaannya. Jangan ubah skema manual lewat dashboard.
- Jika deploy serverless (misalnya Vercel), pakai **connection pooler** Supabase mode transaction.
- Pisahkan environment dev dan prod. Plan gratis bisa dipause saat tidak aktif lama, dan backup harian tidak dijamin. Pertimbangkan ekspor berkala karena history rekap tidak bisa dibuat ulang tanpa CSV aslinya.

### 8.6 Migrasi data dan transisi

- Skrip migrasi sekali jalan. Sumber karyawan: `Daftar Div Pam K3L - REV (1).xlsx` sheet `BIOSTAR`. Sumber device: `perangkat-gabungan.xlsx` setelah Line-nya dilengkapi. Laporkan duplikat, baris kosong, dan NIK berformat tak dikenal.
- Sediakan **impor CSV/xlsx massal** di halaman karyawan dan device.
- Masa transisi: jalankan hasil Sheets dan DB berdampingan pada CSV yang sama (baseline bagian 6). Setelah sama, matikan Google Sheets, hapus dependency `googleapis`, dan rotasi atau cabut kredensial service account. (Selesai di Fase 7: perbandingan identik 2026-12-19, `googleapis` dihapus; rotasi kredensial dikerjakan user, lihat TASKLIST.)

### 8.7 Aturan rekap yang masih perlu diputuskan

- Input **tanggal** untuk shift malam (saat ini hanya jam).
- Zona waktu: timestamp CSV adalah waktu lokal tanpa offset. Simpan `report_date` dan jam sebagai nilai lokal, `created_at` sebagai `timestamptz`.
- Format timestamp berbeda per mesin (FR hari/bulan/tahun, Biostar tahun-bulan-hari), jadi filter tanggal harus diparse per mesin.
- Peringatan untuk file CSV duplikat (hash file), bukan blokir.
- ~~UI perlu menjelaskan mengapa Jakarta + Karawang atau jumlah per Line bisa melebihi Total.~~ Tidak lagi perlu, karena angkanya selalu konsisten. UI menampilkan panel orang yang tap di lebih dari satu Line (4.5).

### 8.8 History rekap

- Penyimpanan lewat tombol **"Simpan ke history"** yang eksplisit, bukan otomatis setiap percobaan.
- Halaman history: daftar (filter tanggal dan pembuat), detail, ekspor, hapus hanya untuk admin.
- Apakah CSV mentah ikut disimpan (Supabase Storage)? Berguna untuk audit, tetapi menambah beban privasi.

### 8.9 Privasi dan kepatuhan

NIK, nama, dan data kehadiran adalah **data pribadi pegawai** (relevan dengan UU PDP). Putuskan retensi history, siapa yang boleh melihat, dan audit perubahan. `.env*` dan `docs/samples/` sudah di-ignore dari git.

### 8.10 Kualitas dan operasional

- **Test sebelum refactor.** Pindahkan logika agregasi menjadi fungsi murni (terpisah dari I/O), lalu tulis unit test untuk `checkTimeRange`, `normalizeNik`, normalisasi nama door, dan agregasi. Jadikan baseline bagian 6 sebagai test regresi.
- Naikkan batas upload (`serverActions.bodySizeLimit`), validasi tipe dan kolom CSV, dan tampilkan error yang jelas di UI (ganti `alert()`).
- Validasi input server (misalnya `zod`) untuk semua form CRUD.
- Jika database gagal, tampilkan error. **Jangan** menghasilkan angka 0.
- Tentukan target deploy dan siapkan environment variable-nya.

---

## 9. Keputusan desain yang disepakati

1. **Kunci pencocokan device.**
   - FR: kode `Fnnn` dari nama door.
   - Biostar: nama lokasi **tanpa awalan `[nn]`**, dinormalisasi (huruf besar, spasi dirapikan atau dibuang). Nomor `[nn]` dan Device ID disimpan sebagai informasi, bukan kunci tunggal.
   - Normalisasi wajib mengatasi spasi ganda dan beda ejaan seperti `DEPJUL` vs `DEP JUL`.
2. **Perangkat pulang** tidak perlu Line. Biarkan `BELUM DITENTUKAN`. Arah tetap ditentukan dari kolom arah di CSV.
3. **`BELUM DITENTUKAN` jangan dimasukkan diam-diam ke Karawang.** Tampilkan sebagai kategori sendiri. **Diputuskan dan dikerjakan di Fase 3:** door tak dikenal dan Line ber-site `BELUM_DITENTUKAN` dihitung sebagai kategori sendiri (kartu "Belum ditentukan" muncul bila lebih dari 0; Total = Jakarta + Karawang + Belum ditentukan). Jakarta/Karawang dibaca dari kolom `site` Line, dan Line tanpa data Site memakai aturan lama (nama mengandung JAKARTA). Baseline sample tidak bergeser karena kategori itu kosong.
4. **Peringatan device tak terdata** muncul saat rekap, hanya dari baris yang lolos filter masuk, dengan tombol tambah device langsung dari peringatan.
5. **Satu daftar karyawan pengamanan** dengan NIK ternormalisasi (angka). NP asli (berhuruf) disimpan sebagai informasi.
6. **SMTP production** memakai Google App Password. Mailtrap hanya untuk development.
7. Pengerjaan Supabase hanya untuk halaman `/`.
8. **Satu orang, satu Line.** Orang dihitung di Line tap masuk terakhirnya (lihat bagian 3). Orang yang tap di lebih dari satu Line tetap ditampilkan di UI (panel dengan riwayat tap), supaya data janggal bisa diperiksa. Aturan ini wajib dibawa ke fungsi agregasi murni di fase 0.

---

## 10. Urutan pengerjaan

| Fase | Isi | Hasil |
|---|---|---|
| 0 | Fungsi agregasi murni + unit test + baseline (bagian 6), naikkan batas upload | Fondasi aman |
| 1 | Supabase + ORM + skema + skrip migrasi (karyawan dan device) | Data pindah, hasil rekap identik dengan baseline |
| 2 | Auth: login, role, proteksi route dan server action, seed admin (tanpa forgot password) | Aplikasi terkunci |
| 3 | CRUD device + deteksi door tak dikenal saat rekap | Masalah device baru selesai |
| 4 | CRUD karyawan pengamanan + impor massal | Masalah karyawan baru selesai |
| 5 | History rekap (snapshot) + halaman history | Rencana 2c selesai |
| 6 | Forgot password + SMTP production | Rencana 2d selesai |
| 7 | Matikan Google Sheets, hapus `googleapis`, rotasi kredensial, hapus `/fr` dan `/biostar` | Migrasi tuntas |

Fase 3 dan 4 sengaja didahulukan sebelum forgot password karena langsung menyelesaikan dua masalah awal. Auth (fase 2) harus ada lebih dulu agar CRUD tidak terbuka untuk umum.

---

## 11. Pertanyaan terbuka

1. ~~Apakah halaman `/fr` dan `/biostar` dihapus?~~ Diputuskan 2026-12-19: dihapus (Fase 7).
2. Apakah spasi ganda pada tiga nama pintu (`[10] UTAS UTARA LT.1 UJUNG  B`, `[09] UTAS UTARA LT.1 UJUNG  A`, `[05] UTAS SELATAN LT.1  A`) memang berubah jadi spasi tunggal di Google Sheets?
3. ~~Line dan Site untuk perangkat yang masih `BELUM DITENTUKAN`~~ Sudah diperbarui di sheet (2026-12-18), semua pintu di CSV sample terpetakan. Yang belum diverifikasi: kebenaran Line tiap perangkat di sheet dan nama asli `F010`.
4. Bagaimana `READER MOBILE` bekerja (apakah menghasilkan baris `masuk`)?
5. ~~Bagaimana tampilan orang di device berstatus `BELUM DITENTUKAN` pada pembagian Jakarta/Karawang (kategori ketiga atau tetap Karawang sementara)? Tidak memengaruhi baseline saat ini karena kategori itu kosong pada sample, tetapi tetap perlu diputuskan untuk device baru (lihat 9.3).~~ Diputuskan di Fase 3: kategori ketiga.
6. Apakah perlu input tanggal untuk shift malam?
7. Untuk mitigasi bencana, apakah tap **pulang** perlu ikut dipertimbangkan? Rekap hanya memakai tap masuk, sehingga orang yang sudah pulang tetap terhitung berada di Line terakhirnya.
8. Apakah CSV mentah perlu disimpan, dan berapa lama history disimpan?
9. Siapa saja user aplikasi dan apa saja rolenya? Siapa yang membuat akun?
10. Target deploy (Vercel, VPS, lainnya)?
