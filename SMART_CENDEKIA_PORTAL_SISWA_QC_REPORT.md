# SMART CENDEKIA (`eduroom`) - LAPORAN EVALUASI & QUALITY CONTROL (QC) PORTAL SISWA

- **Initial Audit Run ID:** `SC-QC-SISWA-20261203-01` (`CONDITIONAL NO-GO`)
- **Remediation & Retest Run ID:** `SC-QC-SISWA-20261203-02`
- **Tanggal Verifikasi Akhir:** `2026-12-03` (WIB)
- **Target Scope:** Fitur Portal Siswa & Ruang Ujian CBT (`Login NIS + Nama Wali`, `/area-siswa/belajar`, `/area-siswa/ujian`, `/area-siswa/ujian/[examId]`, kontrol visibilitas nilai `/admin/cbt/jadwal` & `/admin/cbt/hasil`, serta sinkronisasi `/master/siswa` dan `/profile`)
- **Integritas & Upgrade Database:** Seluruh uji merusak (migrasi, seed ganda, concurrency, security, E2E lintas browser) dijalankan pada PGlite QA terisolasi (`db-qa-retest`) + server produksi terisolasi (`NEXT_DIST_DIR=.next-verify`, `COOKIE_SECURE=false`, port `3099`). Setelah seluruh retest lulus, `eduroom/.data/pglite` dibackup ke `pglite-backup-before-upgrade` dan di-upgrade non-destruktif via `scripts/apply-upgrade-migration.ts` dengan jumlah baris tetap utuh (`{ users: 14, bills: 5, journals: 5 }`) dan dev server port `3000` terverifikasi sehat (`HTTP 200`).
- **Release Gate Verdict:** **`GO (16/16 TEMUAN SP-001 s.d. SP-016 FIXED & VERIFIED)`**

---

## 1. Ringkasan Eksekutif & Cakupan Berkas

Audit awal dan siklus remediasi mencakup seluruh alur Portal Siswa beserta integrasi modul terkait:
- **Frontend & Halaman:** `src/components/auth/login-form.tsx`, `src/app/(app)/area-siswa/belajar/page.tsx`, `src/components/phase6/portal-siswa-client.tsx`, `src/app/(app)/area-siswa/ujian/page.tsx`, `src/app/(app)/area-siswa/ujian/[examId]/page.tsx`, `src/components/phase6/student-exam-runner.tsx`, `src/components/phase3/cbt-exams-client.tsx`, `src/components/phase3/cbt-results-client.tsx`, `src/components/phase1/students-client.tsx`, `src/components/school-switcher.tsx`, `src/components/profile/profile-client.tsx`.
- **Backend, Helper, Query & Skema:** `src/actions/auth.ts`, `src/actions/student-cbt.ts`, `src/actions/portals.ts`, `src/actions/assessment.ts`, `src/actions/people.ts`, `src/actions/users.ts`, `src/actions/profile.ts`, `src/lib/session.ts`, `src/lib/security.ts`, `src/lib/student-portal-helpers.ts`, `src/lib/phase6-queries.ts`, `src/db/schema.ts`, `drizzle/0000_qc_remediation_schema.sql`, `drizzle/0001_qc_remediation_upgrade.sql`.
- **Suite Pengujian Permanen:** `tests/domain-logic.test.ts`, `tests/concurrency.test.ts`, `tests/security-and-tenant.test.ts`, `tests/cross-browser-e2e.py`.

Ringkasan perbaikan per tingkat keparahan:
- **S0 (Blocker):** `0` temuan awal (`0` sisa).
- **S1 (High):** `7` temuan (`SP-001` s.d. `SP-007`) -> **7/7 `FIXED & VERIFIED`**.
- **S2 (Medium):** `6` temuan (`SP-008` s.d. `SP-013`) -> **6/6 `FIXED & VERIFIED`**.
- **S3 (Low):** `3` temuan (`SP-014` s.d. `SP-016`) -> **3/3 `FIXED & VERIFIED`**.

---

## 2. Perbandingan Hasil Verifikasi Sebelum vs Sesudah Remediasi

| Kategori Uji | Kondisi Sebelum (`...03-01`) | Kondisi Sesudah (`...03-02`) | Bukti Empiris Teramati |
| :--- | :--- | :--- | :--- |
| TypeScript & ESLint | **PASS** (`0` error) | **PASS** (`0` error) | `npx tsc --noEmit` & `npm run lint` keluar `0`; `tsconfig.json` bersih tanpa `.next-verify/types/**/*.ts` |
| Unit Tests (`test:unit`) | `19/19 PASS` (6 suite) | **`21/21 PASS`** (6 suite) | Penambahan test WIB second-precision timestamp, grace window `5s`/`15s`, mapping `23505` NIS, dan `/area-siswa/ujian` RBAC (`600.9 ms`) |
| Isolated Build (`.next-verify`) | Exit `0` | **Exit `0`** | `Compiled successfully in 25.7s`, rute `/area-siswa/ujian` (`141 B`), `/area-siswa/belajar` (`15.1 kB`), `/area-siswa/ujian/[examId]` (`10.5 kB`) terbundel |
| Migration Parity (`0000` vs `0001`) | **FAIL `SP-003`** (`false` setelah `0000`) | **PASS (8/8 `true`)** | `tablesAfter0000: 80`; `showResultsCol`, `hasCustomPasswordCol`, `nisIdx`, `nisUniq` seluruhnya `true` setelah `0000` saja maupun `0001` 2x |
| DB Concurrency (`test:concurrency`) | `7` skenario PASS | **`8/8 PASS`** | Mencakup uji #8: penolakan NIS duplikat beda spasi/kapital + race insert `cbt_attempts` & conditional finish single-winner |
| CBT DB & Schema (`test-student-cbt-db.ts`) | `duplicateNisAllowedInDb: true` | **`duplicateNisAllowedInDb: false`** | Double-insert winners = `1`, JSONB merge = `true`, double-submit = `1`, backup 80 tabel (`358` baris) |
| Security Suite (`test:security`) | `9/9 PASS` | **`10/10 PASS`** | Ditambah uji #10: redirect unauth/auth `/area-siswa/ujian`, anti-leak `"token":"` di `/area-siswa/belajar`, `Ujian Tidak Tersedia` pada ID `999999` |
| Cross-Browser (`tests/cross-browser-e2e.py`) | Belum mencakup `siswa` & redirect `/area-siswa/ujian` | **Chrome, Firefox, WebKit `ok=True`** | Seluruh 9 `roleChecks=True` (termasuk `guru_erapor_blocked`, `siswa_ujian_redirect`, `siswa_portal_no_overflow`, `siswa_profile_name_locked`), `consoleErrors=[]`, `pageErrors=[]`, `mobileOverflow=false` |
| Login & Profil Siswa (`SP-002`, `SP-014`, `SP-015`) | Fallback Nama Wali tetap lolos; input plaintext | **TERKUNCI & VERIFIED** | `studentPasswordInputType: "password"`, `bagasNameInputDisabled: true`, ganti sandi pakai `"Susilo Pratama"` sukses, login selanjutnya via `"Susilo Pratama"` ditolak (`guardianFallbackDisabledAfterPasswordChange: true`), sandi baru berhasil, DB `siswa_bagas.hasCustomPassword: true` |
| Server CBT Deadline Probe (`SP-001`) | Jawaban `"34":"B"` tersimpan saat timer beku (`score: 50`) | **DITOLAK SERVER (`score: 0`, `{}`)** | Saat `window.setInterval` dibekukan pada ujian expired (`id=69`), klik opsi `B` ditolak (`expired: true`), memicu auto-submit, DB pasca-uji: `status: "SELESAI"`, `answersKeys: []`, `score: 0` |
| Sticky & Mobile Topbar (`SP-008`, `SP-009`) | Mobile overlap `22.52 px`; exam bar tertutup `56 px` | **Overlap `0 px` (Desktop & Mobile)** | `mobileHeaderCheck: { triggerOverlapsRightCluster: false, rightClippedPx: 0 }`; saat `scrollY: 500` pada `/area-siswa/ujian/1`: Desktop `header.bottom=56, examBar.top=72, overlapPx=0`; Mobile `header.bottom=56, examBar.top=56, overlapPx=0` |
| Core Web Vitals & Browser Retest (`qc_portal_siswa_e2e.py`) | `CLS=0.0`, `LCP=3096 ms` | **`CLS=0.0`, `LCP=964.0 ms`, `FCP=964.0 ms`** | `0` failed requests, `0` console/page errors di Chrome/Firefox/WebKit, wheel scroll berjalan normal (`464`/`465`/`461` px pada `/area-siswa/belajar`) |
| Upgrade DB Lokal (`.data/pglite`) | Belum di-upgrade | **SUKSES NON-DESTRUKTIF** | Backup tersimpan di `pglite-backup-before-upgrade`; `apply-upgrade-migration.ts` sukses (`{ users: 14, bills: 5, journals: 5 }`); `GET http://127.0.0.1:3000/api/health` HTTP `200` |

---

## 3. Status Seluruh Temuan (`SP-001` s.d. `SP-016`)

### A. Severity S0 (Blocker)
**`0` temuan S0.** Redaksi skor ujian, penyaringan `exam.token`, pemisahan kunci jawaban soal CBT, serta proteksi IDOR `?studentId` untuk peran `SISWA` terverifikasi aman.

### B. Severity S1 (High) - `7/7 FIXED & VERIFIED`

1. **`SP-001` [FIXED & VERIFIED] Penegakan Batas Waktu Ujian CBT di Server & Presisi Detik:**
   - **Perubahan:** Menambahkan `EXAM_SAVE_GRACE_SECONDS = 5`, `EXAM_SUBMIT_GRACE_SECONDS = 15`, `formatJakartaStampWithSeconds`, dan `isExamTimeExpired` di [student-portal-helpers.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/lib/student-portal-helpers.ts). Di [student-cbt.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/student-cbt.ts), `formatNowStamp()` kini berpresisi detik (`YYYY-MM-DD HH:MM:SS`), `saveStudentAnswerAction` menolak simpanan lewat batas waktu (`{ ok: false, expired: true }`), dan `submitStudentExamAction` menolak merge `answersSnapshot` jika melewati batas waktu atau ujian tidak `BERLANGSUNG`.
   - **Verifikasi:** Probe freeze `window.setInterval` pada `qaExpiredExamId=35` mengonfirmasi klik jawaban memicu penolakan save dan auto-submit; inspeksi DB pasca-uji (`verify-post-retest.ts`) membuktikan `sitiExpiredAttempt` (`id=69`) berstatus `SELESAI`, `answersKeys: []`, `score: 0`.

2. **`SP-002` [FIXED & VERIFIED] Penonaktifan Fallback `Nama Wali` Setelah Sandi Pribadi Disetel:**
   - **Perubahan:** Menambah kolom `users.has_custom_password` (`hasCustomPassword`, default `false`) di [schema.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/db/schema.ts), migrasi `0000`/`0001`, dan [session.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/lib/session.ts). [auth.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/auth.ts) hanya mengizinkan `matchesStudentGuardianName` jika `!user.hasCustomPassword`. [profile.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/profile.ts) mengizinkan siswa yang belum memiliki sandi pribadi memverifikasi perubahan sandi pertama memakai Nama Wali/Ayah/Ibu lalu menyetel `hasCustomPassword: true` + merotasi `tokenVersion`. [users.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/users.ts) dan [profile-client.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/profile/profile-client.tsx) diselaraskan dengan label & petunjuk kontekstual.
   - **Verifikasi:** `qc_portal_siswa_e2e.py` memverifikasi akun `siswa_bagas` mengganti sandi memakai `"Susilo Pratama"`, percobaan login ulang memakai `"Susilo Pratama"` ditolak (`guardianFallbackDisabledAfterPasswordChange: true`), sandi baru `"BagasBaru123!"` berhasil masuk, dan DB `siswa_bagas.hasCustomPassword === true`.

3. **`SP-003` [FIXED & VERIFIED] Sinkronisasi Skema `0000` vs `0001` untuk Instalasi Baru:**
   - **Perubahan:** Menambahkan `cbt_exams.show_results_to_students`, `users.has_custom_password`, `student_profiles_nis_idx`, dan `student_profiles_school_nis_uniq` ke [0000_qc_remediation_schema.sql](file:///d:/worklify/PSD/New%20folder/m/eduroom/drizzle/0000_qc_remediation_schema.sql) serta menyamakan [0001_qc_remediation_upgrade.sql](file:///d:/worklify/PSD/New%20folder/m/eduroom/drizzle/0001_qc_remediation_upgrade.sql).
   - **Verifikasi:** `test-migrations.ts` mengonfirmasi 80 tabel dan keempat kolom/indeks ada tepat setelah `0000` saja maupun setelah `0001` dijalankan 2x (`true` semua). `drizzle-kit push --force` dan `apply-upgrade-migration.ts` ke `.data/pglite` sukses bersih.

4. **`SP-004` [FIXED & VERIFIED] Halaman Indeks `/area-siswa/ujian` Bebas `404`:**
   - **Perubahan:** Membuat [page.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/app/(app)/area-siswa/ujian/page.tsx) yang memanggil `requirePageAccess("/area-siswa/ujian")` lalu mengalihkan ke `/area-siswa/belajar`.
   - **Verifikasi:** `test:security`, `cross-browser-e2e.py` (Chrome/Firefox/WebKit), dan `qc_portal_siswa_e2e.py` memverifikasi unauth dialihkan ke `/login`, sedangkan `SISWA` terautentikasi dialihkan bersih ke `/area-siswa/belajar` (`HTTP 200`).

5. **`SP-005` [FIXED & VERIFIED] Unique Constraint NIS `(school_id, lower(trim(nis)))`:**
   - **Perubahan:** Menambahkan `student_profiles_school_nis_uniq` di [schema.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/db/schema.ts), pemetaan error Postgres `23505` di [security.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/lib/security.ts), serta validasi eksplisit duplikat NIS di `createStudentAction`, `updateStudentAction`, dan `importStudentsCsvAction` ([people.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/people.ts)).
   - **Verifikasi:** `test-student-cbt-db.ts` dan `tests/concurrency.test.ts` mengonfirmasi penolakan duplikat NIS beda huruf/spasi (`duplicateNisAllowedInDb: false`); `tests/domain-logic.test.ts` memverifikasi pesan error ramah `"NIS sudah terdaftar pada unit sekolah ini."`.

6. **`SP-006` [FIXED & VERIFIED] Sinkronisasi State `StudentExamRunner` Saat Transisi Attempt:**
   - **Perubahan:** Menambahkan `key` pada `<StudentExamRunner>` di [page.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/app/(app)/area-siswa/ujian/[examId]/page.tsx) serta `useEffect` sinkronisasi `answers`, `lastPersistedRef`, `cheatCount`, `remainingSec`, `saveState`, dan `autoSubmittedRef` di [student-exam-runner.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase6/student-exam-runner.tsx).
   - **Verifikasi:** Alur State A -> verifikasi token `"qc2026"` langsung merender `Soal 1 / 3` dengan timer dan sinkronisasi penuh tanpa perlu reload manual browser.

7. **`SP-007` [FIXED & VERIFIED] Filter Tahun Ajaran Aktif Jadwal Siswa & Penyatuan Grading CBT:**
   - **Perubahan:** Menggabungkan `innerJoin` ke `academic_years` (`isActive = true`) pada query jadwal di [phase6-queries.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/lib/phase6-queries.ts), memanggil `gradeCbtPgQuestions` di `finishAttemptAction` ([assessment.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/assessment.ts)), dan memvalidasi kecocokan `exam.classroomId` pada `createCbtAttemptAction`.
   - **Verifikasi:** Pemeriksaan tipe TypeScript (`tsc --noEmit`), build `.next-verify`, dan E2E siklus penilaian CBT PG+Essay (`skor 100`, `TUNTAS KKM`) lulus penuh.

### C. Severity S2 (Medium) - `6/6 FIXED & VERIFIED`

8. **`SP-008` [FIXED & VERIFIED] Perbaikan Tumpang Tindih `SchoolSwitcher` di Mobile `375px`:**
   - **Perubahan:** Mengubah label teks unit terkunci pada [school-switcher.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/school-switcher.tsx) menjadi `hidden sm:inline` dengan `shrink-0` dan `aria-label` lengkap.
   - **Verifikasi:** `qc_portal_siswa_e2e.py` pada viewport `375x812` mengukur `triggerOverlapsRightCluster: false` dan `rightClippedPx: 0` serta `overflow: false` di seluruh 6 tab.

9. **`SP-009` [FIXED & VERIFIED] Sticky Header Ujian CBT Tidak Tertutup Header AppShell:**
   - **Perubahan:** Mengubah kelas sticky bar di [student-exam-runner.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase6/student-exam-runner.tsx) menjadi `sticky top-14 md:top-[72px] z-20`.
   - **Verifikasi:** Pengukuran geometri saat `scrollY: 500` pada `/area-siswa/ujian/1` membuktikan `overlapPx: 0` di desktop `1440x900` (`header.bottom=56`, `examBar.top=72`) maupun mobile `375x812` (`header.bottom=56`, `examBar.top=56`).

10. **`SP-010` [FIXED & VERIFIED] Mode Preview Admin Read-Only Tegas:**
    - **Perubahan:** Menyembunyikan tombol kumpul tugas LMS dan form pengiriman Mading saat `!isStudentSelf` dengan lencana `"Mode Preview (Hanya Lihat)"` di [portal-siswa-client.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase6/portal-siswa-client.tsx), serta mengunci `submitLmsAssignmentAction` di [portals.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/portals.ts) khusus peran `SISWA`.
    - **Verifikasi:** `qc_portal_siswa_e2e.py` mode Admin Preview mengonfirmasi `adminPreviewShowsMadingForm: false`, `adminPreviewShowsTaskSubmitBtn: false`, `adminPreviewShowsReadonlyBadge: true`.

11. **`SP-011` [FIXED & VERIFIED] Penguncian UX Tugas LMS Berstatus `DINILAI`:**
    - **Perubahan:** Menampilkan badge `"Sudah Dinilai (Terkunci)"` alih-alih tombol `"Ubah Jawaban"` pada [portal-siswa-client.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase6/portal-siswa-client.tsx) saat `mySub?.status === "DINILAI"`.
    - **Verifikasi:** `qc_portal_siswa_e2e.py` mengonfirmasi `lmsDinilaiShowsUbahJawabanBtn: false`.

12. **`SP-012` [FIXED & VERIFIED] Reset Indikator `"Tersimpan"` per Soal, Dedupe Essay `onBlur`, & Validasi Tab Switch:**
    - **Perubahan:** Reset `saveState` ke `"idle"` saat `currentIndex` berubah dan pembatalan `essayTimerRef` + pengecekan `lastPersistedRef` saat `onBlur` di [student-exam-runner.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase6/student-exam-runner.tsx), serta validasi `exam.status === "BERLANGSUNG"` + belum kedaluwarsa di `reportStudentTabSwitchAction` ([student-cbt.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/student-cbt.ts)).
    - **Verifikasi:** `q1SavedIndicator: true`, `q2UnansweredStaleTersimpanBug: false`, `tabSwitchAntiCheatBannerShown: true`.

13. **`SP-013` [FIXED & VERIFIED] Pembatasan Query & Lazy Book Lookup di `getStudentPortalData`:**
    - **Perubahan:** Mendorong filter `lmsMaterials` (rombel) dan `madingSubmissions` (`APPROVED` atau penulis) ke SQL dengan `.limit(50)`, membatasi `lmsSubmissions` (`.limit(100)`), `studentBills`/`cbtAttempts`/`libraryLoans` (`.limit(50)`), dan hanya mengambil `libraryBooks` untuk `loanBookIds` via `inArray` di [phase6-queries.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/lib/phase6-queries.ts).
    - **Verifikasi:** `tsc --noEmit`, `npm run build`, serta pemeriksaan waktu muat `/area-siswa/belajar` (`LCP = 964.0 ms`, `CLS = 0.0`).

### D. Severity S3 (Low) - `3/3 FIXED & VERIFIED`

14. **`SP-014` [FIXED & VERIFIED] Masking Sandi Siswa Default & Penguncian Nama Lengkap `SISWA`:**
    - **Perubahan:** Menjaga `showPassword` tetap `false` pada [login-form.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/auth/login-form.tsx) saat berpindah tab, menonaktifkan input `#p-name` untuk `SISWA` di [profile-client.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/profile/profile-client.tsx), dan mengunci `users.name` di `updateProfileAction` ([profile.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/profile.ts)).
    - **Verifikasi:** `studentPasswordInputType: "password"`, `bagasNameInputDisabled: true`, serta `siswa_profile_name_locked: true` di Chrome/Firefox/WebKit.

15. **`SP-015` [FIXED & VERIFIED] Kebersihan Kode (`rel="noopener noreferrer"`, Guard Skema URL, Zero Em Dash, Filter Kelas):**
    - **Perubahan:** Memvalidasi skema `https?://` dan menambahkan `rel="noopener noreferrer"` pada tautan materi di [portal-siswa-client.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase6/portal-siswa-client.tsx), mengganti em dash literal dengan `"-"` di [students-client.tsx](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/components/phase1/students-client.tsx), dan memvalidasi `exam.classroomId` di `createCbtAttemptAction` ([assessment.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/src/actions/assessment.ts)).

16. **`SP-016` [FIXED & VERIFIED] Integrasi Pengujian Portal Siswa ke Suite Permanen Proyek:**
    - **Perubahan:** Memperluas [domain-logic.test.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/tests/domain-logic.test.ts), [concurrency.test.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/tests/concurrency.test.ts), [security-and-tenant.test.ts](file:///d:/worklify/PSD/New%20folder/m/eduroom/tests/security-and-tenant.test.ts), dan [cross-browser-e2e.py](file:///d:/worklify/PSD/New%20folder/m/eduroom/tests/cross-browser-e2e.py) dengan skenario Portal Siswa.
    - **Verifikasi:** Seluruh suite permanen lulus penuh (`21/21` unit, `8/8` concurrency, `10/10` security, `3/3` cross-browser Chrome/Firefox/WebKit `ok=True`).

---

## 4. Kesimpulan Release Gate

Seluruh temuan `SP-001` hingga `SP-016` telah diperbaiki dan diverifikasi ulang secara empiris dengan hasil lulus 100% di pemeriksaan statis, migrasi skema, integritas DB PGlite, keamanan HTTP/RSC, uji fungsional & responsivitas lintas browser (Chrome, Firefox, WebKit), serta upgrade aman database lokal. Status rilis Portal Siswa Smart Cendekia: **`GO`**.
