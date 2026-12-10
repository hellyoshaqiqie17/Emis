# Dokumentasi Teknis Implementasi Sistem Manajemen Sekolah Smart Cendekia

Dokumen ini merangkum seluruh arsitektur teknis, basis data, keamanan, modul fungsional, antarmuka pengguna, dan hasil verifikasi pada aplikasi **Smart Cendekia** (rekonstruksi penuh fitur referensi `dev.eduroomapp.com`) di workspace `eduroom`. Seluruh komponen dibangun dengan data langsung dari basis data relasional tanpa data tiruan statis (*hardcoded dummy data*).

---

## 1. Ringkasan Eksekutif dan Metrik Terverifikasi

Aplikasi ini merupakan Sistem Manajemen Sekolah (School ERP) multi-lembaga berbasis web penuh yang mencakup operasional yayasan, sekolah formal, pesantren, keuangan double-entry, POS kantin RFID, CBT, E-Rapor, perpustakaan, sarpras, BK, E-Office, HR payroll, SPMB/PPDB zonasi, CMS publik, LMS guru, 4 portal peran mandiri, kustomisasi tema, utilitas maintenance IT, serta lokalisasi 4 bahasa.

| Metrik Teknis | Jumlah Terverifikasi | Lokasi Sumber Utama |
| :--- | :--- | :--- |
| Tabel Database PostgreSQL (`pgTable`) | 80 tabel | `src/db/schema.ts` |
| Tipe Enum Database (`pgEnum`) | 22 enum | `src/db/schema.ts` |
| File Halaman (`page.tsx`) | 115 halaman (7 rute publik/login + 107 rute app konkret + 1 fallback `[...slug]`) | `src/app/` |
| API Endpoint (`route.ts`) | 1 endpoint (`/api/health`) | `src/app/api/health/route.ts` |
| Peran Pengguna (RBAC Roles) | 20 peran | `src/lib/roles.ts` |
| Modul Server Actions | 21 file `.ts` (189 fungsi async ekspor) | `src/actions/` |
| Modul Library & Query Loader | 24 file `.ts` | `src/lib/` |
| File Komponen UI (`.tsx`) | 130 file komponen | `src/components/` |
| Rute Navigasi Sidebar + Hidden (`NAV_LEAVES`) | 107/107 terpenuhi (0 halaman placeholder tersisa) | `src/lib/nav.ts` |

---

## 2. Stack Teknologi dan Konfigurasi Proyek

### 2.1 Dependensi Utama (`package.json`)

| Kategori | Paket & Versi | Peran Teknis |
| :--- | :--- | :--- |
| Framework & Runtime | `next` (`15.5.29`), `react` (`19.1.0`), `react-dom` (`19.1.0`), `typescript` (`^5`) | App Router SSR, Server Components, Server Actions |
| Styling & UI Primitives | `tailwindcss` (`^4`), `@tailwindcss/postcss` (`^4`), `tw-animate-css` (`^1.4.0`), `radix-ui` (`^1.8.1`), `lucide-react` (`^1.74.0`), `class-variance-authority` (`^0.7.1`), `clsx` (`^2.1.1`), `tailwind-merge` (`^3.7.0`), `next-themes` (`^0.4.6`), `sonner` (`^2.0.8`) | Design system Light/Dark, komponen aksesibel, ikonografi, toast |
| Database & ORM | `drizzle-orm` (`^0.45.4`), `drizzle-kit` (`^0.31.11`), `@electric-sql/pglite` (`^0.5.16`), `pg` (`^8.23.1`), `tsx` (`^4.23.15`) | Skema type-safe, PGlite embedded lokal, Connection Pool PostgreSQL produksi |
| Keamanan & Validasi | `jose` (`^6.2.17`), `bcryptjs` (`^3.0.3`), `zod` (`^4.6.7`) | JWT HS256 kompatibel Edge Middleware, hashing kata sandi, validasi input |

### 2.2 Skrip dan Konfigurasi Build

- **`package.json` Scripts:** `dev` (`next dev`), `build` (`next build`), `start` (`next start`), `lint` (`eslint`), `db:push` (`drizzle-kit push`), `db:seed` (`tsx src/db/seed.ts`), `db:studio` (`drizzle-kit studio`).
- **`next.config.ts`:**
  - `distDir: process.env.NEXT_DIST_DIR || ".next"` memungkinkan isolasi direktori build verifikasi (`.next-verify`) agar tidak menimpa cache dev server `.next`.
  - `serverExternalPackages: ["@electric-sql/pglite", "pg", "bcryptjs"]` mencegah bundler mencoba membundel paket native/WASM dan modul hashing sisi server ke edge/client bundle.
- **`eslint.config.mjs`:** Mengabaikan `.next/**`, `.next-verify/**`, `out/**`, `build/**`, dan `next-env.d.ts` menggunakan `eslint-config-next` `15.5.29`.
- **`drizzle.config.ts` & `docker-compose.yml`:** Mengatur dialect `postgresql` untuk skema `./src/db/schema.ts`, mendukung transisi instan antara PGlite lokal (`pglite://./.data/pglite`) dan container `postgres:16-alpine` (`eduroom_postgres`).

---

## 3. Arsitektur Database dan Strategi Dual-Driver (`src/db/`)

### 3.1 Mekanisme Dual-Driver dan Lazy Proxy (`src/db/index.ts`)

Sistem koneksi database menggunakan pola dual-driver berdasarkan variabel lingkungan `DATABASE_URL`:
1. **Mode Produksi / PostgreSQL Eksternal (`DATABASE_URL=postgres://...`):** Menggunakan `drizzle-orm/node-postgres` dengan `pg.Pool` (`max: 20` koneksi, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`).
2. **Mode Lokal / Portable (`DATABASE_URL` kosong atau `pglite://./.data/pglite`):** Otomatis membuat direktori lokal dengan `mkdirSync(..., { recursive: true })` dan menjalankan embedded `@electric-sql/pglite` berdialek PostgreSQL tanpa membutuhkan layanan database terpisah.
3. **Inisialisasi Lazy `Proxy` (`globalThis.__db`):** Ekspor `db` dibungkus dengan JavaScript `Proxy` yang hanya mengeksekusi `create()` saat properti atau query dipanggil pertama kali. Pola ini penting karena mencegah proses `next build` membuka kunci direktori `.data/pglite` saat fase pengumpulan halaman statis/dinamis. (Catatan operasional PGlite: hentikan `npm run dev` sebelum menjalankan `db:push` atau `db:seed` karena PGlite mengunci satu proses per direktori data.)

### 3.2 Daftar Lengkap 22 Enum PostgreSQL (`src/db/schema.ts`)

`role`, `school_level`, `semester`, `gender`, `student_status`, `employment_status`, `alumni_status`, `attendance_status`, `attendance_source`, `leave_type`, `leave_status`, `journal_status`, `guest_status`, `billing_type`, `bill_status`, `payment_method`, `verification_status`, `savings_tx_type`, `wa_log_status`, `cms_post_category`, `landing_kind`, `coa_account_type`.

### 3.3 Inventaris Lengkap 80 Tabel PostgreSQL per Fase

| Fase / Domain | Jml | Nama Tabel Aktual (`src/db/schema.ts`) |
| :--- | :---: | :--- |
| **Fase 0: Inti Multi-Tenant & Audit** | 4 | `foundations`, `schools`, `users`, `audit_logs` |
| **Fase 1: Akademik, SDM, KBM & Kiosk** | 17 | `academic_years`, `rooms`, `classrooms`, `subjects`, `time_slots`, `teaching_assignments`, `schedules`, `operational_rules`, `holidays`, `student_profiles`, `staff_profiles`, `alumni`, `attendances`, `leave_requests`, `teaching_journals`, `guest_logs`, `calendar_memos` |
| **Fase 2: Keuangan, Smart Tarif, Tabungan & WA** | 9 | `fee_categories`, `tarif_categories`, `smart_tarif_matrix`, `student_bills`, `payment_transactions`, `online_payment_verifications`, `savings_transactions`, `wa_gateway_configs`, `wa_broadcast_logs` |
| **Master COA, CMS Awal & Metadata Sistem** | 6 | `chart_of_accounts`, `cms_pages`, `public_posts`, `landing_contents`, `system_phases`, `master_options` |
| **Fase 3: CBT, E-Rapor, Pesantren & Wali Murid** | 8 | `cbt_question_banks`, `cbt_questions`, `cbt_exams`, `cbt_attempts`, `erapor_kkms`, `erapor_settings`, `boarding_report_settings`, `student_guardians` |
| **Fase 4: Smart Accounting & Kantin POS RFID** | 6 | `accounting_journals`, `accounting_journal_lines`, `canteen_stands`, `canteen_products`, `canteen_sales`, `canteen_settlements` |
| **Fase 5: Perpustakaan, Sarpras, BK, E-Office & HR** | 17 | `library_categories`, `library_racks`, `library_books`, `library_ebooks`, `library_loans`, `library_settings`, `asset_categories`, `assets`, `asset_loans`, `bk_rules`, `bk_cases`, `letter_categories`, `letter_templates`, `letters`, `letter_format_settings`, `hr_salary_settings`, `hr_payrolls` |
| **Fase 6: PPDB Zonasi, CMS Lanjutan & LMS** | 10 | `ppdb_waves`, `ppdb_settings`, `ppdb_applicants`, `ppdb_selection_exams`, `cms_sliders`, `cms_programs`, `cms_teams`, `mading_submissions`, `lms_materials`, `lms_submissions` |
| **Fase 7: Tema Aplikasi, Maintenance & i18n** | 3 | `app_theme_settings`, `system_maintenance_logs`, `custom_translations` |

Seluruh tabel operasional mengikat relasi `schoolId` ke `schools.id` sebagai batas isolasi unit lembaga, dan dilengkapi proses seeding idempoten di `src/db/seed.ts` (menggunakan `bcryptjs` cost factor 10 serta pemeriksaan data awal agar aman dijalankan berulang kali).

---

## 4. Arsitektur Keamanan, Autentikasi, RBAC dan Multi-Tenant

### 4.1 Autentikasi Stateless JWT pada Edge Runtime (`src/lib/auth.ts`, `src/middleware.ts`)

1. **Token Sesi:** Saat login berhasil, `loginAction` memverifikasi kata sandi hash `bcryptjs`, lalu menerbitkan JWT HS256 (`jose/jwt/sign`) berdurasi 7 hari (`SESSION_MAX_AGE = 604800` detik) ke dalam HTTP-only cookie bernama `eduroom_session` yang memuat `userId`, `username`, `name`, `role`, dan `schoolId`.
2. **Penjaga Edge Middleware (`src/middleware.ts`):**
   - Mengecualikan aset internal `/_next/*`, file berekstensi statis, rute publik (`/`, `/lembaga`, `/spmb`, `/hubungi-kami`, `/profil/*`, `/informasi/*`), serta `/api/health`.
   - Memverifikasi token melalui `verifySessionToken(token)` (`jose/jwt/verify`). Pengguna tanpa sesi dialihkan ke `/login?next=<pathname>`. Pengguna terautentikasi yang membuka `/login` langsung diarahkan ke `homeFor(session.role)`.
   - Menerapkan kebijakan **default-deny** melalui `canAccess(session.role, pathname)` dari `src/lib/nav.ts`: rute di luar peta navigasi atau rute dengan daftar peran yang tidak cocok ditolak dan diarahkan ke `homeFor(session.role)?denied=1`.
   - Konstruksi URL pengalihan membaca header `x-forwarded-host` dan `x-forwarded-proto` agar tetap akurat di belakang reverse proxy maupun akses IP/domain lokal.

### 4.2 Matriks 20 Peran RBAC dan Pembatasan Cakupan (`src/lib/roles.ts`, `src/lib/nav.ts`, `src/lib/scope-guard.ts`)

- **Peran Lintas Lembaga (`GLOBAL_ROLES` dengan `schoolId = null`):** `SUPER_ADMIN`, `ADMIN_YAYASAN`, `KETUA_YAYASAN`, `DIREKTUR`, `BENDAHARA_YAYASAN`. Dapat melihat data konsolidasi seluruh unit atau berpindah fokus unit melalui cookie `eduroom_school_id` (`switchSchoolScopeAction`).
- **Peran Unit Lembaga & Fungsional:** `KEPALA_SEKOLAH`, `ADMIN_LEMBAGA`, `TATA_USAHA`, `BENDAHARA_LEMBAGA`, `SARPRAS`, `SATPAM`, `ADMIN_PESANTREN`, `USTADZ`, `GURU`, `WALI_KELAS`, `BK`, `PUSTAKAWAN`.
- **Peran Portal Mandiri:** `SISWA`, `CALON_SISWA`, `ORANG_TUA` yang diarahkan ke portal masing-masing (`/area-siswa/belajar`, `/portal-ppdb/dashboard`, `/orangtua/dashboard`), sedangkan `GURU`, `USTADZ`, dan `WALI_KELAS` memiliki `homeFor` ke `/guru/lms`.
- **Rute Khusus IT (`ONLY_IT`):** `/app-theme`, `/translations`, dan 4 utilitas `/admin/maintenance/*` didefinisikan dengan array `ONLY_IT = []` di `src/lib/nav.ts`, di mana fungsi `allowed` hanya meloloskan `role === "SUPER_ADMIN"`. Akun non-IT (termasuk `KEPALA_SEKOLAH`, `ADMIN_YAYASAN`, atau `SISWA`) diblokir di Middleware maupun di dalam setiap Server Action.
- **Isolasi Tenant (`src/lib/scope-guard.ts`):** Setiap query memakai `resolveQuerySchoolId(user, scopeSchoolId)` untuk membatasi pembacaan, dan setiap Server Action memanggil `canWriteSchool(user, targetSchoolId)` untuk mencegah manipulasi lintas sekolah.
- **Pertahanan Lapis Aplikasi:**
  - Validasi input ketat menggunakan schema `zod` pada seluruh 21 file Server Actions sebelum operasi database.
  - Pencatatan rekam jejak di tabel `audit_logs` melalui `recordAudit()` (`src/lib/audit.ts`) lengkap dengan alamat IP (`x-forwarded-for`/`x-real-ip`), `userId`, `action`, `entity`, `entityId`, dan payload `meta`.
  - Pencegahan kebocoran driver server ke klien dengan memisahkan konstanta & rumus murni klien ke file tersendiri (`src/lib/phase1-constants.ts`, `src/lib/accounting-math.ts`, `src/lib/phase5-helpers.ts`, `src/lib/phase6-helpers.ts`, `src/lib/phase7-helpers.ts`) terpisah dari query database (`*-queries.ts`, `accounting-engine.ts`).
  - Tidak ada penggunaan `dangerouslySetInnerHTML`; seluruh data dari CMS dan pengguna dirender aman oleh JSX React.

---

## 5. Rincian Teknis Implementasi per Fase (Fase 0 sampai Fase 7)

### 5.1 Fase 0: Fondasi Multi-Tenant, Portal Publik, Manajemen Akun dan Sekolah
- **Rute:** `/`, `/lembaga`, `/spmb`, `/informasi`, `/hubungi-kami`, `/profil/[slug]`, `/login`, `/dashboard`, `/master/sekolah`, `/users`, `/profile`, `/api/health`.
- **Komponen & Aksi:** `src/actions/auth.ts`, `src/actions/schools.ts`, `src/actions/users.ts`, `src/actions/profile.ts`; komponen `src/components/public/*`, `src/components/auth/login-form.tsx`, `src/components/dashboard/dashboard-client.tsx`, `src/components/schools/schools-client.tsx`, `src/components/users/users-client.tsx`, `src/components/profile/profile-client.tsx`.
- **Teknis:** `ADMIN_LEMBAGA` dibatasi di `users.ts` agar hanya dapat membuat atau mengedit akun non-global pada unit sekolahnya sendiri. Endpoint `/api/health` melakukan query cepat `count()` terhadap tabel `schools` untuk memverifikasi konektivitas database secara real-time.

### 5.2 Fase 1: Master Data, Penjadwalan Otomatis, Presensi RFID, KBM dan Keamanan Satpam
- **Rute:** `/master/{tahun-ajaran,ruangan,kelas,matapelajaran,jam-pelajaran,tugas-mengajar,siswa,guru,alumni}`, `/akademik/{jadwal,generate-jadwal-otomatis,monitoring,absensi/input,absensi/monitoring-izin}`, `/pengaturan/jam-operasional`, `/harilibur`, `/kalender`, `/kiosk`, `/satpam/{monitor,monitor-qr}`, `/pimpinan/tamu`, `/laporan/{absensi,guru,rekap-jurnal,siswa/detail,smart-kinerja-guru}`.
- **Logika Teknis Inti (`src/actions/timetable.ts`, `src/actions/attendance-ops.ts`, `src/actions/academic-master.ts`, `src/actions/people.ts`):**
  - **Smart Auto-Timetabling Engine (`autoGenerateScheduleAction`):** Mengurutkan beban mengajar (`teaching_assignments`) berdasarkan jam mingguan terbesar terlebih dahulu (*most-constrained-first*), memecah JP menjadi blok berurutan 2 atau 1 JP (`splitWeeklyHours`), memprioritaskan penyebaran hari berbeda dalam satu kelas, dan memverifikasi tiga himpunan anti-bentrok (`teacherBusy`, `classBusy`, `roomBusy`) di dalam `time_slots` non-istirahat sebelum menyimpan jadwal ke tahun ajaran aktif.
  - **Kiosk RFID & Aturan Operasional:** Validasi kartu RFID terhadap profil siswa/PTK, mencocokkan hari libur nasional/sekolah (`holidays`) serta jam masuk/telat dari `operational_rules`.
  - **Jurnal KBM & Pengawasan Gerbang:** Pengisian jurnal mengajar oleh guru (`startTeachingJournalAction`, `finishTeachingJournalAction`), persetujuan izin siswa/staf, impor massal siswa dan mapel berbasis parser CSV (`src/lib/csv.ts`), serta pencatatan tamu pimpinan dan pemindaian QR oleh satpam (`guest_logs`).

### 5.3 Fase 2: Keuangan Sekolah, Smart Tarif, Kasir SPP, Tabungan dan WA Gateway
- **Rute:** `/keuangan/{dashboard,pos-biaya,smart-tarif,tagihan/buat,pembayaran,verifikasi-online}`, `/pesantren/tabungan`, `/wa-gateway`, `/broadcast`.
- **Logika Teknis Inti (`src/actions/finance.ts`, `src/actions/whatsapp.ts`):**
  - Matriks tarif dinamis (`smart_tarif_matrix`) yang memetakan `fee_categories` terhadap `tarif_categories` dan penugasan tarif spesifik per siswa (`assignStudentTarifAction`).
  - Pembuatan tagihan massal (`generateBillsAction`), pembayaran kasir di loket dengan dukungan cicilan parsial maupun pelunasan penuh (`processBillPaymentAction`), alur verifikasi bukti transfer daring (`submitOnlineVerificationAction`, `approveVerificationAction`, `rejectVerificationAction`), mutasi setoran dan penarikan tabungan santri/siswa (`processSavingsAction`), serta konfigurasi gateway WhatsApp dan log pengiriman broadcast (`wa_gateway_configs`, `wa_broadcast_logs`).

### 5.4 Fase 3: CBT, E-Rapor, Rapor Pesantren, Kenaikan Kelas, Yayasan dan Wali Murid (12 Rute)
- **Rute:** `/admin/cbt/{bank-soal,jadwal,monitoring,hasil}`, `/admin/erapor/{kkm,setting,wali-murid}`, `/pesantren/pengaturan-rapor`, `/master/{yayasan,rombel-siswa}`, `/kesiswaan/{penaikan-kelas,kelulusan}`, `/yayasan/{monitoring-kbm,export-pdf}`.
- **Logika Teknis Inti (`src/actions/assessment.ts`, `src/actions/erapor-master.ts`, `src/lib/phase3-queries.ts`):**
  - Pengelolaan bank soal dan jadwal ujian token CBT, monitoring sesi aktif siswa dengan fitur tandai pelanggaran (`flagAttemptCheatAction`), paksa selesai (`finishAttemptAction`), koreksi nilai esai/akhir (`updateAttemptScoreAction`), dan reset percobaan (`resetAttemptAction`).
  - Penetapan KKM mapel, format rapor akademik dan pesantren (`boarding_report_settings`), penautan akun orang tua ke siswa (`student_guardians`), proses promosi kenaikan kelas massal (`promoteStudentsAction`), kelulusan menjadi alumni (`graduateStudentsAction`), serta halaman monitoring KBM dan ekspor cetak laporan yayasan.

### 5.5 Fase 4: Smart Accounting Double-Entry dan Kantin POS RFID (10 Rute)
- **Rute:** `/keuangan/akuntansi/{coa,kas,journals,ledger}`, `/keuangan/akuntansi/laporan/{laba-rugi,neraca,arus-kas,realisasi-perbulan}`, `/keuangan/manajemen-kantin`, `/kantin/masuk`.
- **Logika Teknis Inti (`src/lib/accounting-engine.ts`, `src/lib/accounting-math.ts`, `src/actions/accounting.ts`, `src/actions/canteen.ts`):**
  - **Double-Entry Engine:** `createManualJournalAction` memvalidasi minimal 2 baris akun, tidak boleh satu baris mengisi debit sekaligus kredit, dan total Debit harus sama persis dengan total Kredit sebelum ditulis ke `accounting_journals` dan `accounting_journal_lines`. Pencatatan Kas Masuk (`KM-*`) dan Kas Keluar (`KK-*`) otomatis membentuk jurnal berpasangan.
  - **Laporan Keuangan Otomatis (`accounting-math.ts`):** Menghitung saldo penutupan per akun sesuai saldo normal (`DEBIT`/`KREDIT`), menyusun Laba Rugi (Pendapatan dikurangi Beban), Neraca (Aset = Kewajiban + Ekuitas + Laba Tahun Berjalan), Arus Kas, dan Matriks Realisasi Bulanan 12 bulan. Penghapusan akun COA yang sudah memiliki riwayat jurnal dicegah di server.
  - **POS Kantin RFID (`checkoutCanteenSaleAction`, `settleCanteenStandAction`):** Mendukung pembayaran `TUNAI`, `QRIS`, dan `TABUNGAN` (memverifikasi kecukupan saldo `student_profiles.savingsBalance`, memotong saldo siswa secara atomik, dan mencatat mutasi `TARIK` di `savings_transactions`). Stok produk dikurangi otomatis, omzet dibagi sesuai persentase komisi stand (`commissionPct`, default 10%), hak bersih ditambahkan ke saldo stand (`canteen_stands.balance`), dan pencairan dana stand (`settleCanteenStandAction`) otomatis memposting jurnal akuntansi.

### 5.6 Fase 5: Perpustakaan, Sarpras, BK, E-Office dan HR Payroll (21 Rute)
- **Rute:**
  - Perpustakaan: `/perpustakaan/{kategori,buku,sirkulasi,ebook,ebook/upload,laporan,pengaturan}`
  - Sarpras: `/sarpras/{kategori,inventaris,peminjaman,laporan}`
  - Bimbingan Konseling: `/kesiswaan/bk`, `/kesiswaan/bk/master`, `/kesiswaan/bk/create`
  - E-Office: `/e-office/{kategori,template,surat-masuk,surat-keluar,settings/format}`
  - HR & Payroll: `/hr/{salary-settings,payroll}`
- **Logika Teknis Inti (`src/lib/phase5-helpers.ts`, `src/lib/phase5-queries.ts`, `src/actions/library-assets.ts`, `src/actions/bk-eoffice.ts`, `src/actions/hr-payroll.ts`):**
  - **Perpustakaan:** Kalkulasi otomatis denda keterlambatan harian (`computeLateFine` berbasis tanggal UTC), sinkronisasi jumlah eksemplar tersedia saat pinjam/kembali/hilang, katalog e-book sekolah/daring, dan 3 pilihan metode tagih denda (`TUNAI`, `TAGIHAN_SISWA`, `TABUNGAN`).
  - **Sarpras & BK:** Manajemen aset inventaris dengan kondisi (`BAIK`, `RUSAK_RINGAN`, `RUSAK_BERAT`, `SERVIS`), soft-delete pengarsipan aset, pelacakan peminjaman ruang/barang, serta master aturan poin BK dan catatan kasus pembinaan (`RINGAN`, `SEDANG`, `BERAT`).
  - **E-Office:** Generator nomor surat dinamis (`formatLetterNumber`) dengan token `{SEQ}`, `{CAT}`, `{UNIT}`, `{ROMAN_MONTH}`, `{MONTH}`, `{YEAR}`, substitusi template `{{variable}}`, serta 4 pilihan tata letak kop surat (`LOGO_KIRI`, `LOGO_KANAN`, `KIRI_KANAN`, `TENGAH_ATAS`) pada kertas `A4`/`F4`.
  - **HR Payroll Terintegrasi Akuntansi (`generateMonthlyPayrollAction`, `markPayrollPaidAction`):** Menghitung gaji bersih PTK aktif dengan formula berikut:

$$\text{Take Home Pay} = \max\bigl(0,\ \text{baseSalary} + \text{positionAllowance} + (\text{jtmCount} \times \text{honorPerJtm}) - (\text{absentDays} \times \text{absencePenaltyPerDay})\bigr)$$

    Data `jtmCount` ditarik dari `teaching_assignments`, sedangkan `presentDays` (`HADIR`/`TERLAMBAT`) dan `absentDays` (`ALPA`) ditarik langsung dari `attendances` bulan berjalan. Slip berstatus `DIBAYAR` dikunci dari timpa ulang. Saat `markPayrollPaidAction` disahkan, sistem otomatis membuat jurnal akuntansi sumber `PAYROLL` (Debit akun beban gaji `5-101`, Kredit akun bank/kas `1-102`).

### 5.7 Fase 6: SPMB/PPDB Zonasi, CMS Website, LMS Guru dan 4 Portal Mandiri (17 Rute)
- **Rute:**
  - PPDB & SPMB: `/ppdb/manage`, `/ppdb/manage/{gelombang,verifikasi,ranking-zonasi,ujian-seleksi}`, `/spmb/pengaturan`
  - CMS & Mading: `/pengaturan/website/{sliders,programs,posts,mading/moderasi}`, `/pengaturan/admin/cms/{pages,teams,settings}`
  - Portal Peran: `/guru/lms`, `/area-siswa/belajar`, `/orangtua/dashboard`, `/portal-ppdb/dashboard`
- **Logika Teknis Inti (`src/lib/phase6-helpers.ts`, `src/lib/phase6-queries.ts`, `src/actions/ppdb.ts`, `src/actions/cms.ts`, `src/actions/portals.ts`):**
  - **Rumus Haversine & Skor Komposit Zonasi PPDB:** Jarak pendaftar ke koordinat sekolah dihitung dengan `haversineDistanceKm(lat1, lon1, lat2, lon2)` menggunakan jari-jari bumi 6.371 km (dibulatkan 2 desimal). Pada jalur `ZONASI`, `computePpdbCompositeScore` menggabungkan skor kedekatan radius `max(0, 100 - (dist / radius) * 55)` berbobot `0.6` dengan skor akademik (rerata rapor atau `0.5 * rapor + 0.5 * nilai CBT`) berbobot `0.4`.
  - **Auto-Ranking Kuota (`autoRankZonasiAction`):** Mengurutkan kandidat berstatus `VERIFIED` berdasarkan skor komposit tertinggi (tie-breaker jarak terdekat lalu ID pendaftar), lalu menetapkan status `DITERIMA` (peringkat `0..quota-1`), `CADANGAN` (`ceil(quota * 0.2)` kursi berikutnya), dan `TIDAK_LULUS`.
  - **CMS Website & Portal Mandiri:** Slider, program unggulan, berita, halaman profil dinamis (`/profil/[slug]`), tim pimpinan, dan moderasi mading siswa langsung memperbarui konten halaman publik melalui `src/lib/site-data.ts`. Portal siswa, orang tua (berdasarkan `student_guardians`), guru LMS, dan PPDB membatasi akses mutasi agar setiap pengguna hanya dapat mengelola materi/tugas/lamaran miliknya sendiri.

### 5.8 Fase 7: Tema Global, Utilitas Maintenance IT, Backup JSON dan Lokalisasi 4 Bahasa (6 Rute + Topbar Switcher)
- **Rute:** `/app-theme`, `/admin/maintenance/{clear-cache,storage-link,migrate,backup}`, `/translations`.
- **Logika Teknis Inti (`src/lib/phase7-helpers.ts`, `src/lib/phase7-queries.ts`, `src/actions/system-admin.ts`, `src/components/language-switcher.tsx`, `src/app/(app)/layout.tsx`):**
  - **Kustomisasi Tema SSR:** `app/(app)/layout.tsx` membaca `app_theme_settings` di server dan menyuntikkan atribut `data-accent` (`EMERALD`, `TEAL`, `BLUE`, `SLATE`, `AMBER`), `data-radius` (`SM` `0.375rem`, `MD` `0.625rem`, `LG` `0.875rem`), serta `sidebarStyle` (`INSET`/`COMPACT`) ke root wrapper `.admin-theme`, sehingga preferensi tema langsung aktif sejak render pertama tanpa kedipan layar.
  - **Utilitas Maintenance Khusus `SUPER_ADMIN`:**
    1. `runClearCacheAction`: Menjalankan `revalidatePath("/", "layout")` serta 6 jalur utama dan mencatat log di `system_maintenance_logs`.
    2. `runStorageLinkAction`: Memastikan folder `public/uploads` ada (`mkdirSync`) serta memverifikasi izin baca-tulis (`fs.accessSync`) dan jumlah file.
    3. `runMigrationVerifyAction`: Mengeksekusi query SQL langsung ke `information_schema.tables` (`table_schema = 'public'`) dan memeriksa status `system_phases`, ditambah statistik baris live dari 12 tabel inti di `getMaintenanceDiagnostics`.
    4. `runSystemBackupAction`: Mengekspor snapshot JSON lengkap berisi manifest dan data dari 10 tabel master/konfigurasi inti (`foundations`, `schools`, `academic_years`, `system_phases`, `app_theme_settings`, `custom_translations`, `ppdb_settings`, `library_settings`, `cms_pages`, `public_posts`) yang langsung diunduh oleh browser admin.
  - **Lokalisasi 4 Bahasa (`id`, `en`, `pt`, `tet`):** Komponen `LanguageSwitcher` di topbar menyimpan pilihan bahasa ke cookie `eduroom_locale` (berlaku 1 tahun) lewat `setUserLocaleAction`. Label pada Shell dan halaman diterjemahkan melalui `tLookup(dict, key, locale, fallback)` yang mendukung override langsung dari tabel `custom_translations` melalui halaman `/translations`.

---

## 6. Sistem Desain, Identitas Visual dan Animasi UI

1. **Palet Warna Terpadu dan Keterbacaan (`src/app/globals.css`):**
   - Menggabungkan gaya bersih modern minimalis ala Shikshaloy, CueDesign, dan Kobra Systems pada tampilan publik maupun dashboard internal.
   - **Light Mode:** Latar shell `#f2f4f7`, latar halaman `#f8f9fb`, kartu putih `#ffffff`, teks utama `#111827`, warna primer Emerald `#047857`, aksen `#e6f7f0` (`#065f46`), border `#e5e7eb`.
   - **Dark Mode:** Latar shell `#0e0f12`, latar halaman `#161618`, kartu `#1c1d21`, teks utama `#f4f4f6`, warna primer `#10b981` (`#052e16`), border `#2a2b31`, lengkap dengan catchlight tepi atas `.dark .kobra-card` (`inset 0 1px 0 rgba(255, 255, 255, 0.06)`).
   - Mendukung mode terang/gelap pengguna melalui `next-themes` (`src/components/theme-provider.tsx` & `theme-toggle.tsx`).
2. **Identitas Logo (`src/components/brand-mark.tsx`):**
   - Menggunakan SVG vektor khusus **School Crest** (`BrandMark`: siluet atap akademis di atas buku terbuka) dengan varian default dan emerald, mendukung mode ringkas (`compact`) dan penyembunyian subjudul di layar kecil (`hideSubtitleOnMobile`).
   - Bahasa antarmuka dibersihkan dari istilah teknis pengembangan (tidak menampilkan nama framework atau istilah pengembang ke pengguna akhir).
3. **Sistem Animasi Tenang dan Aksesibel (`src/components/ui/kobra-motion.tsx` & `globals.css`):**
   - `KobraReveal` dengan stagger terkontrol maksimal `210ms` (`Math.min(index * 35, 210)`) memakai `@keyframes kobraReveal` (`240ms cubic-bezier(0.22, 1, 0.36, 1)`).
   - `.kobra-scroll-item` mengadopsi prinsip *progressive reveal* (`opacity: 1` secara default saat SSR agar tidak pernah menyebabkan layar putih kosong bila skrip tertunda) yang dipicu oleh `IntersectionObserver` dan listener scroll pasif (`useInViewOnce`).
   - Mematuhi media query `@media (prefers-reduced-motion: reduce)` secara penuh.
4. **Navigasi dan Responsivitas Mobile (`src/components/app-shell.tsx`, `app-sidebar.tsx`, `command-search.tsx`):**
   - Mendukung pencarian cepat rute (`CommandSearch`), penukar unit lembaga (`SchoolSwitcher`), penukar bahasa (`LanguageSwitcher`), dan panel menu mobile responsif tanpa overflow horizontal pada viewport `375x812`.

---

## 7. Panduan Menjalankan Aplikasi dan Daftar Akun Demo

### 7.1 Konfigurasi Lingkungan (`.env.example`)

```env
# Kosongkan atau gunakan pglite://./.data/pglite untuk pengembangan lokal tanpa server DB terpisah
# DATABASE_URL=postgres://postgres:postgres@localhost:5432/eduroom

AUTH_SECRET=ganti-dengan-kunci-rahasia-produksi-minimal-32-karakter
```

### 7.2 Urutan Perintah Setup dan Build

```bash
# 1. Instalasi dependensi
npm install

# 2. Push skema 80 tabel ke PGlite atau PostgreSQL (pastikan dev server tidak sedang berjalan jika memakai PGlite)
npm run db:push

# 3. Isi data awal lengkap seluruh fase (idempoten)
npm run db:seed

# 4. Jalankan server pengembangan lokal
npm run dev

# 5. Build produksi terisolasi tanpa mengganggu cache .next dev server (PowerShell Windows)
$env:NEXT_DIST_DIR=".next-verify"; npm run build
```

Untuk beralih ke PostgreSQL produksi, jalankan `docker compose up -d` (menggunakan `docker-compose.yml`), set `DATABASE_URL` ke string koneksi PostgreSQL di `.env.local`, lalu ulangi `npm run db:push` dan `npm run db:seed`.

### 7.3 Daftar Akun Demo Ter-seed (`src/db/seed.ts`)

Semua akun demo di bawah ini memakai kata sandi seragam **`password123`**:

| Email Akun | Peran (`role`) | Cakupan Akses Utama |
| :--- | :--- | :--- |
| `admin@eduroomapp.com` | `SUPER_ADMIN` | Akses penuh seluruh 107 modul, tema global, maintenance & i18n |
| `yayasan@eduroomapp.com` | `ADMIN_YAYASAN` | Manajemen yayasan, sekolah, user, akademik & keuangan konsolidasi |
| `ketua@eduroomapp.com` | `KETUA_YAYASAN` | Monitoring pimpinan, keuangan konsolidasi & laporan yayasan |
| `kepsek.sma@eduroomapp.com` | `KEPALA_SEKOLAH` | Operasional penuh unit SMA (akademik, sarpras, HR, PPDB, CMS) |
| `admin.sd@eduroomapp.com` | `ADMIN_LEMBAGA` | Administrasi penuh & manajemen user non-global unit SD |
| `bendahara.sma@eduroomapp.com` | `BENDAHARA_LEMBAGA` | Kasir SPP, Smart Tarif, Akuntansi Double-Entry, Kantin & HR Payroll |
| `budi.guru@eduroomapp.com` | `GURU` | Portal Pengajar (`/guru/lms`), jadwal, jurnal mengajar & penilaian |
| `rina.guru@eduroomapp.com` | `WALI_KELAS` | Portal Pengajar (`/guru/lms`), E-Rapor, kenaikan kelas & kehadiran |
| `ali.siswa@eduroomapp.com` | `SISWA` | Portal Siswa (`/area-siswa/belajar`): LMS, CBT, jadwal, tagihan & tabungan |
| `siti.siswa@eduroomapp.com` | `SISWA` | Portal Siswa (`/area-siswa/belajar`) |
| `bagas.siswa@eduroomapp.com` | `SISWA` | Portal Siswa (`/area-siswa/belajar`) |
| `naila.siswa@eduroomapp.com` | `SISWA` | Portal Siswa (`/area-siswa/belajar`) |
| `hendra.wali@eduroomapp.com` | `ORANG_TUA` | Portal Wali Santri (`/orangtua/dashboard`) memantau data anak terkait |
| `nadia.ppdb@eduroomapp.com` | `CALON_SISWA` | Portal PPDB Siswa (`/portal-ppdb/dashboard`) status berkas & zonasi |

*(Tercatat pula email `sekretariat@smartcendekia.sch.id` pada entitas profil yayasan `foundations`.)*

---

## 8. Catatan Masalah Teknis (Troubleshooting) dan Ringkasan Verifikasi

### 8.1 Masalah Teknis yang Diselesaikan Selama Pengembangan

1. **Tabrakan Cache Build antara `next dev` dan `next build` (`Cannot find module './vendor-chunks/@radix-ui.js'`):**
   - *Akar masalah:* Menjalankan `next build` saat `next dev` aktif menimpa artefak vendor chunk di direktori `.next`.
   - *Solusi:* Menambahkan `distDir: process.env.NEXT_DIST_DIR || ".next"` di `next.config.ts`, memasukkan `.next-verify/**` ke `eslint.config.mjs` dan `.gitignore`, sehingga build verifikasi selalu terisolasi di `.next-verify`.
2. **Kendala Ruang Disk Windows pada Direktori Sistem (`C:`):**
   - *Solusi:* Mengarahkan cache `npm` dan direktori temporer eksekusi skrip verifikasi ke `.cache` di dalam drive workspace `D:` agar proses build dan instalasi tetap stabil.
3. **Potensi Layar Kosong saat SSR pada Animasi Scroll dan Prefetch Redirect Auth:**
   - *Solusi:* Mengubah default CSS `.kobra-scroll-item` menjadi `opacity: 1` dengan transisi progresif serta menyesuaikan tombol CTA landing page berdasarkan status autentikasi agar tidak memicu prefetch ke rute terproteksi saat pengguna belum login.
4. **Ketidaksesuaian Tipe Prop `BrandMark` di Modul E-Office:**
   - *Solusi:* Memperbaiki pemanggilan komponen logo di `src/components/phase5/eoffice-format-client.tsx` menjadi `<BrandMark compact href="/e-office/settings/format" />`.
5. **Ketidaksesuaian Ekspor Tipe pada Portal Siswa dan Orang Tua (Fase 6):**
   - *Solusi:* Mendefinisikan tipe lokal `AttendanceRow` pada `portal-orangtua-client.tsx` dan `portal-siswa-client.tsx` alih-alih bergantung pada ekspor tipe yang tidak tersedia.
6. **Duplikasi Rule CSS pada `globals.css` saat Menambahkan Preset Tema Fase 7:**
   - *Solusi:* Membersihkan rule duplikat sehingga blok selektor `.admin-theme[data-accent=...]` dan `.admin-theme[data-radius=...]` hanya didefinisikan satu kali tepat setelah `.dark .admin-theme`.
7. **Penyelarasan ID Pengguna Seeded pada Pengujian Otomatis (`smoke_test.py`):**
   - *Solusi:* Menyesuaikan verifikasi portal mandiri Fase 6 terhadap ID baris database aktual hasil seed (`siswa=8`, `orangtua=9`, `calonsiswa=10`) sehingga pengujian end-to-end berjalan akurat.

### 8.2 Rekap Hasil Verifikasi Akhir Proyek

- **Pemeriksaan Tipe & Linter:** `npx tsc --noEmit` (0 error) dan `npm run lint` (0 error).
- **Production Build:** `NEXT_DIST_DIR=.next-verify npm run build` berhasil membangun seluruh 115 rute + API route tanpa error.
- **Pemeriksaan Antarmuka & Kelengkapan Rute:** Total **107/107** rute dari `NAV_LEAVES` memiliki file `page.tsx` konkret (`0` halaman placeholder), `0` pola komponen bermasalah (`SelectItem` bernilai kosong/slop).
- **Pengujian Otomatis & RBAC (`smoke_test.py`):** **141/141** skenario verifikasi rute dan kontrol akses negatif lulus (termasuk pembuktian penolakan akses `ONLY_IT` terhadap peran `KEPALA_SEKOLAH` dan `SISWA`, serta isolasi data portal mandiri).
- **Audit Peramban Langsung (Playwright) per Fase (Fase 0 hingga Fase 7):** Verifikasi interaktif pada desktop dan viewport mobile (`375x812`) menunjukkan 0 console error, 0 kegagalan jaringan HTTP tak terduga, perpindahan bahasa `ID`/`EN` real-time, pratinjau tema `Biru Akademika`, serta nol overflow horizontal di seluruh halaman yang diaudit.
