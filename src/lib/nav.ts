import { homeFor, ROLE_LABEL, type Role } from "./roles";

// Navigation map. Sections, groups, labels and URLs mirror the reference sidebar
// (eduroomapp.com, logged in as Super Admin) one-to-one, so every reference route
// exists here. `phase` = development phase from IMPLEMENTATION_PLAN.md that ships
// the module. `roles` = who may open it; SUPER_ADMIN can open everything.
//
// The per-role access below is our assumption: the demo account only exposes the
// Super Admin view, so the reference's exact matrix for other roles is unknown.
//
// Edge-safe: imported by middleware, so no React / icon imports here. Icons are
// string keys resolved in the client sidebar.

export type Phase = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type NavLeaf = {
  label: string;
  href: string;
  phase: Phase;
  roles: readonly Role[];
  hidden?: boolean; // reachable route, not shown in the sidebar
};

export type NavGroup = {
  label: string;
  icon: string;
  href?: string;
  phase?: Phase;
  roles?: readonly Role[];
  children?: NavLeaf[];
};

export type NavSection = { title: string; items: NavGroup[] };

const EXEC: Role[] = ["ADMIN_YAYASAN", "KETUA_YAYASAN", "DIREKTUR"];
const MGMT: Role[] = [...EXEC, "KEPALA_SEKOLAH", "ADMIN_LEMBAGA"];
const ACADEMIC: Role[] = [...MGMT, "TATA_USAHA", "ADMIN_PESANTREN"];
const FINANCE: Role[] = [...EXEC, "BENDAHARA_YAYASAN", "KEPALA_SEKOLAH", "BENDAHARA_LEMBAGA"];
const TEACHERS: Role[] = ["GURU", "USTADZ", "WALI_KELAS"];
const STAFF: Role[] = [
  ...MGMT,
  "BENDAHARA_YAYASAN",
  "TATA_USAHA",
  "BENDAHARA_LEMBAGA",
  "SARPRAS",
  "SATPAM",
  "ADMIN_PESANTREN",
  "BK",
  "PUSTAKAWAN",
];
const ALL: Role[] = [...STAFF, ...TEACHERS, "SISWA", "CALON_SISWA", "ORANG_TUA"];
const ONLY_IT: Role[] = [];

const leaf = (label: string, href: string, phase: Phase, roles: readonly Role[], hidden = false): NavLeaf => ({
  label,
  href,
  phase,
  roles,
  hidden,
});

export const NAV: NavSection[] = [
  {
    title: "Dashboard Utama",
    items: [
      { label: "Dasbor Integrasi", icon: "gauge", href: "/dashboard", phase: 0, roles: STAFF },
      { label: "Smart Kalender", icon: "calendar", href: "/kalender", phase: 1, roles: [...STAFF, ...TEACHERS] },
      {
        label: "Yayasan",
        icon: "gauge",
        children: [
          leaf("Live KBM", "/yayasan/monitoring-kbm", 1, MGMT, true),
          leaf("Export PDF", "/yayasan/export-pdf", 1, MGMT, true),
        ],
      },
    ],
  },
  {
    title: "Master Data",
    items: [
      {
        label: "Data Institusi",
        icon: "school",
        children: [
          leaf("Manajemen Yayasan", "/master/yayasan", 3, EXEC),
          leaf("Profil Lembaga", "/master/sekolah", 0, MGMT),
          leaf("Tahun Pelajaran", "/master/tahun-ajaran", 1, ACADEMIC),
          leaf("Rombel / Kelas", "/master/kelas", 1, ACADEMIC),
          leaf("Data Ruangan", "/master/ruangan", 1, [...ACADEMIC, "SARPRAS"]),
        ],
      },
      {
        label: "Data Kurikulum",
        icon: "book",
        children: [
          leaf("Mata Pelajaran", "/master/matapelajaran", 1, ACADEMIC),
          leaf("Jam Belajar", "/master/jam-pelajaran", 1, ACADEMIC),
          leaf("Beban Mengajar", "/master/tugas-mengajar", 1, ACADEMIC),
        ],
      },
      {
        label: "Peserta Didik & PTK",
        icon: "users",
        children: [
          leaf("Buku Induk Siswa", "/master/siswa", 1, [...ACADEMIC, "BK"]),
          leaf("Data Siswa per Kelas", "/master/rombel-siswa", 3, ACADEMIC),
          leaf("Direktori PTK", "/master/guru", 1, ACADEMIC),
          leaf("Data Alumni", "/master/alumni", 1, ACADEMIC),
        ],
      },
    ],
  },
  {
    title: "Manajemen KBM",
    items: [
      {
        label: "Jadwal & Presensi",
        icon: "calendar-clock",
        children: [
          leaf("Jadwal Pelajaran", "/akademik/jadwal", 1, [...ACADEMIC, ...TEACHERS]),
          leaf("Generate Jadwal (Auto)", "/akademik/generate-jadwal-otomatis", 1, ACADEMIC),
          leaf("Jam Operasional", "/pengaturan/jam-operasional", 1, ACADEMIC),
          leaf("Absensi Siswa", "/akademik/absensi/qr", 1, [
            ...ACADEMIC,
            ...TEACHERS,
            "SATPAM",
          ]),
          leaf("Input Presensi Manual", "/akademik/absensi/input", 1, ACADEMIC),
          leaf("Pantau KBM", "/akademik/monitoring", 1, ACADEMIC),
          leaf("Kalender Pendidikan", "/harilibur", 1, ACADEMIC),
          leaf("Pantau Izin PTK", "/akademik/absensi/monitoring-izin", 1, ACADEMIC),
        ],
      },
      {
        label: "Asesmen & Evaluasi",
        icon: "award",
        children: [
          leaf("Bank Soal CBT", "/admin/cbt/bank-soal", 3, ACADEMIC),
          leaf("Jadwal & Sesi Ujian", "/admin/cbt/jadwal", 3, ACADEMIC),
          leaf("Monitoring Ujian", "/admin/cbt/monitoring", 3, ACADEMIC),
          leaf("Hasil & Nilai Ujian", "/admin/cbt/hasil", 3, ACADEMIC),
          leaf("Kenaikan Kelas", "/kesiswaan/penaikan-kelas", 3, [...ACADEMIC, "WALI_KELAS"]),
          leaf("Kelulusan Akhir", "/kesiswaan/kelulusan", 3, ACADEMIC),
        ],
      },
      {
        label: "Laporan Akademik",
        icon: "line-chart",
        children: [
          leaf("Detail Presensi Siswa", "/laporan/siswa/detail", 1, [...ACADEMIC, ...TEACHERS]),
          leaf("Rekap Presensi", "/laporan/absensi", 1, [...ACADEMIC, ...TEACHERS]),
          leaf("Kinerja Pendidik", "/laporan/smart-kinerja-guru", 1, ACADEMIC),
          leaf("Rekap Jurnal Harian", "/laporan/rekap-jurnal", 1, ACADEMIC),
        ],
      },
    ],
  },
  {
    title: "Manajemen Keuangan",
    items: [
      {
        label: "Administrasi Pembayaran",
        icon: "wallet",
        children: [
          leaf("Dasbor Keuangan", "/keuangan/dashboard", 2, FINANCE),
          leaf("Loket Transaksi", "/keuangan/pembayaran", 2, FINANCE),
          leaf("Buat Tagihan Siswa", "/keuangan/tagihan/buat", 2, FINANCE),
          leaf("Verifikasi Online", "/keuangan/verifikasi-online", 2, FINANCE),
          leaf("Komponen Tarif", "/keuangan/pos-biaya", 2, FINANCE),
          leaf("Setting Tarif Cerdas", "/keuangan/smart-tarif", 2, FINANCE),
        ],
      },
      {
        label: "Tabungan Siswa",
        icon: "piggy-bank",
        href: "/pesantren/tabungan",
        phase: 2,
        roles: [...FINANCE, "ADMIN_PESANTREN"],
      },
      {
        label: "Bisnis & Koperasi",
        icon: "store",
        children: [
          leaf("Manajemen Dana Kantin", "/keuangan/manajemen-kantin", 4, FINANCE),
          leaf("Sistem POS Kantin", "/kantin/masuk", 4, FINANCE),
        ],
      },
      {
        label: "Smart Accounting",
        icon: "calculator",
        children: [
          leaf("Chart of Account (CoA)", "/keuangan/akuntansi/coa", 4, FINANCE),
          leaf("Buku Kas (In/Out)", "/keuangan/akuntansi/kas", 4, FINANCE),
          leaf("Jurnal Umum", "/keuangan/akuntansi/journals", 4, FINANCE),
          leaf("Buku Besar", "/keuangan/akuntansi/ledger", 4, FINANCE),
          leaf("Laporan Laba Rugi", "/keuangan/akuntansi/laporan/laba-rugi", 4, FINANCE),
          leaf("Laporan Neraca", "/keuangan/akuntansi/laporan/neraca", 4, FINANCE),
          leaf("Laporan Arus Kas", "/keuangan/akuntansi/laporan/arus-kas", 4, FINANCE),
          leaf("Realisasi Anggaran", "/keuangan/akuntansi/laporan/realisasi-perbulan", 4, FINANCE),
        ],
      },
    ],
  },
  {
    title: "Manajemen Operasional",
    items: [
      {
        label: "Keamanan & Front Desk",
        icon: "shield",
        children: [
          leaf("Monitor Gerbang", "/satpam/monitor", 1, [...MGMT, "SATPAM", "TATA_USAHA"]),
          leaf("Monitor Scan QR", "/satpam/monitor-qr", 1, [...MGMT, "SATPAM", "TATA_USAHA"]),
          leaf("Buku Tamu Terpadu", "/pimpinan/tamu", 1, [...MGMT, "SATPAM", "TATA_USAHA"]),
          leaf("Layar Kiosk", "/kiosk", 1, [...MGMT, "SATPAM", "TATA_USAHA"]),
        ],
      },
      {
        label: "Perpustakaan Digital",
        icon: "library",
        children: [
          leaf("Sirkulasi Peminjaman", "/perpustakaan/sirkulasi", 5, [...MGMT, "PUSTAKAWAN"]),
          leaf("Katalog Buku Cetak", "/perpustakaan/buku", 5, [...MGMT, "PUSTAKAWAN"]),
          leaf("Katalog E-Book", "/perpustakaan/ebook", 5, [...MGMT, "PUSTAKAWAN"]),
          leaf("Upload E-Book", "/perpustakaan/ebook/upload", 5, [...MGMT, "PUSTAKAWAN"]),
          leaf("Kategori & Rak", "/perpustakaan/kategori", 5, [...MGMT, "PUSTAKAWAN"]),
          leaf("Laporan & Denda", "/perpustakaan/laporan", 5, [...MGMT, "PUSTAKAWAN"]),
        ],
      },
      {
        label: "Sarana Prasarana",
        icon: "boxes",
        children: [
          leaf("Inventaris Aset", "/sarpras/inventaris", 5, [...MGMT, "SARPRAS"]),
          leaf("Peminjaman Barang", "/sarpras/peminjaman", 5, [...MGMT, "SARPRAS"]),
          leaf("Laporan Kondisi Aset", "/sarpras/laporan", 5, [...MGMT, "SARPRAS"]),
          leaf("Kategori Aset", "/sarpras/kategori", 5, [...MGMT, "SARPRAS"]),
        ],
      },
      {
        label: "Bimbingan Konseling",
        icon: "heart-handshake",
        children: [
          leaf("Dasbor BK", "/kesiswaan/bk", 5, [...MGMT, "BK"]),
          leaf("Catat Kasus Siswa", "/kesiswaan/bk/create", 5, [...MGMT, "BK"]),
          leaf("Master Tata Tertib", "/kesiswaan/bk/master", 5, [...MGMT, "BK"]),
        ],
      },
    ],
  },
  {
    title: "Manajemen Tata Usaha",
    items: [
      {
        label: "E-Office & Persuratan",
        icon: "mail",
        children: [
          leaf("Arsip Surat Masuk", "/e-office/surat-masuk", 5, [...MGMT, "TATA_USAHA"]),
          leaf("Arsip Surat Keluar", "/e-office/surat-keluar", 5, [...MGMT, "TATA_USAHA"]),
          leaf("Templat Dokumen", "/e-office/template", 5, [...MGMT, "TATA_USAHA"]),
          leaf("Kategori Surat", "/e-office/kategori", 5, [...MGMT, "TATA_USAHA"]),
          leaf("Siaran Komunikasi (WA)", "/broadcast", 2, [...MGMT, "TATA_USAHA"]),
        ],
      },
      {
        label: "Human Resources (HRD)",
        icon: "user-cog",
        children: [
          leaf("Penggajian (Payroll)", "/hr/payroll", 5, FINANCE),
          leaf("Rekap Kehadiran PTK", "/laporan/guru", 1, [...MGMT, "TATA_USAHA"]),
        ],
      },
      {
        label: "Admisi & PPDB",
        icon: "user-plus",
        children: [
          leaf("Dasbor PPDB", "/ppdb/manage", 6, [...MGMT, "TATA_USAHA"]),
          leaf("Verifikasi Pendaftar", "/ppdb/manage/verifikasi", 6, [...MGMT, "TATA_USAHA"]),
          leaf("Seleksi & Zonasi", "/ppdb/manage/ranking-zonasi", 6, [...MGMT, "TATA_USAHA"]),
          leaf("Gelombang Pendaftaran", "/ppdb/manage/gelombang", 6, [...MGMT, "TATA_USAHA"]),
          leaf("Ujian Seleksi (CBT)", "/ppdb/manage/ujian-seleksi", 6, [...MGMT, "TATA_USAHA"]),
        ],
      },
      {
        label: "Portal Website (CMS)",
        icon: "globe",
        children: [
          leaf("Slider Tampilan", "/pengaturan/website/sliders", 6, [...EXEC, "ADMIN_LEMBAGA"]),
          leaf("Program Unggulan", "/pengaturan/website/programs", 6, [...EXEC, "ADMIN_LEMBAGA"]),
          leaf("Berita & Artikel Publik", "/pengaturan/website/posts", 6, [...EXEC, "ADMIN_LEMBAGA"]),
          leaf("Halaman Profil Web", "/pengaturan/admin/cms/pages", 6, [...EXEC, "ADMIN_LEMBAGA"]),
          leaf("Struktur Organisasi Web", "/pengaturan/admin/cms/teams", 6, [...EXEC, "ADMIN_LEMBAGA"]),
          leaf("Moderasi Mading Siswa", "/pengaturan/website/mading/moderasi", 6, [...EXEC, "ADMIN_LEMBAGA"]),
        ],
      },
    ],
  },
  {
    title: "Pengaturan Sistem",
    items: [
      {
        label: "Konfigurasi Sistem",
        icon: "settings",
        children: [
          leaf("Setting KKM", "/admin/erapor/kkm", 3, [...ACADEMIC, "WALI_KELAS"]),
          leaf("Setting E-Rapor", "/admin/erapor/setting", 3, [...ACADEMIC, "WALI_KELAS"]),
          { ...leaf("Format Rapor Pesantren", "/pesantren/pengaturan-rapor", 3, ACADEMIC), hidden: true },
          leaf("Wali Murid", "/admin/erapor/wali-murid", 3, [...ACADEMIC, "WALI_KELAS"]),
          leaf("Master Komponen Gaji", "/hr/salary-settings", 5, FINANCE),
          leaf("Aturan Perpustakaan", "/perpustakaan/pengaturan", 5, [...MGMT, "PUSTAKAWAN"]),
          leaf("Desain Kop Surat", "/e-office/settings/format", 5, [...MGMT, "TATA_USAHA"]),
          leaf("Setting Syarat PPDB", "/spmb/pengaturan", 6, [...MGMT, "TATA_USAHA"]),
          leaf("Identitas Aplikasi", "/pengaturan/admin/cms/settings", 6, EXEC),
          leaf("Tema Dasbor", "/app-theme", 7, ONLY_IT),
        ],
      },
      {
        label: "Otorisasi Akses",
        icon: "shield-check",
        children: [
          leaf("Manajemen Akun Pengguna", "/users", 0, ["ADMIN_YAYASAN", "ADMIN_LEMBAGA"]),
          leaf("Manajemen Role & Akses", "/roles", 0, ["ADMIN_YAYASAN", "ADMIN_LEMBAGA"]),
          leaf("Koneksi WhatsApp API", "/wa-gateway", 2, ["ADMIN_YAYASAN"]),
        ],
      },
      {
        label: "Utilitas Pemeliharaan Sistem",
        icon: "wrench",
        children: [
          leaf("Bersihkan Cache", "/admin/maintenance/clear-cache", 7, ONLY_IT),
          leaf("Perbaiki Storage Link", "/admin/maintenance/storage-link", 7, ONLY_IT),
          leaf("Jalankan Migrasi DB", "/admin/maintenance/migrate", 7, ONLY_IT),
          leaf("Backup Otomatis Sistem", "/admin/maintenance/backup", 7, ONLY_IT),
        ],
      },
      { label: "Custom Translations", icon: "languages", href: "/translations", phase: 7, roles: ONLY_IT },
    ],
  },
  {
    title: "Pintasan Portal",
    items: [
      {
        label: "Akses Portal (View As)",
        icon: "external-link",
        children: [
          leaf("Portal Pengajar", "/guru/lms", 6, [...MGMT, ...TEACHERS]),
          leaf("Portal Siswa", "/area-siswa/belajar", 6, [...MGMT, "SISWA"]),
          leaf("QR Presensi Saya", "/area-siswa/absensi-qr", 1, [...MGMT, "SISWA"]),
          { ...leaf("Ruang Ujian CBT", "/area-siswa/ujian", 3, ["SISWA"]), hidden: true },
          leaf("Portal Orang Tua / Wali", "/orangtua/dashboard", 6, [...MGMT, "ORANG_TUA"]),
          leaf("Portal PPDB Siswa", "/portal-ppdb/dashboard", 6, [...MGMT, "CALON_SISWA"]),
        ],
      },
    ],
  },
  {
    title: "Pengaturan Akun",
    items: [{ label: "Profil & Sandi", icon: "user-circle", href: "/profile", phase: 0, roles: ALL }],
  },
];

export type NavLeafWithGroup = NavLeaf & { group: string; section: string };

export const NAV_LEAVES: NavLeafWithGroup[] = NAV.flatMap((s) =>
  s.items.flatMap((g) =>
    g.href
      ? [{ label: g.label, href: g.href, phase: g.phase ?? 0, roles: g.roles ?? [], group: g.label, section: s.title }]
      : (g.children ?? []).map((c) => ({ ...c, group: g.label, section: s.title })),
  ),
);

/** Most specific nav entry for a pathname (longest matching href). */
export function findLeaf(pathname: string): NavLeafWithGroup | undefined {
  let best: NavLeafWithGroup | undefined;
  for (const l of NAV_LEAVES) {
    if ((pathname === l.href || pathname.startsWith(l.href + "/")) && (!best || l.href.length > best.href.length)) {
      best = l;
    }
  }
  return best;
}

export type AccessActor =
  | Role
  | {
      role: Role;
      customRoleId?: number | null;
      customRoleName?: string | null;
      customAllowedPaths?: readonly string[] | null;
    };

export type PermissionLeafOption = {
  label: string;
  href: string;
};

export type PermissionGroupOption = {
  key: string;
  label: string;
  icon: string;
  children: PermissionLeafOption[];
};

export type PermissionSectionOption = {
  title: string;
  groups: PermissionGroupOption[];
};

const ALWAYS_ALLOWED_CUSTOM_PATHS = new Set<string>(["/profile"]);
const SYSTEM_ONLY_EXCLUDED_CUSTOM_PATHS = new Set<string>(["/users", "/roles"]);

export const ADMIN_LEMBAGA_RESTRICTED_PATHS = new Set<string>([
  "/master/yayasan",
  "/wa-gateway",
  "/app-theme",
  "/admin/maintenance/clear-cache",
  "/admin/maintenance/storage-link",
  "/admin/maintenance/migrate",
  "/admin/maintenance/backup",
  "/translations",
  "/pengaturan/admin/cms/settings",
]);

function isAssignablePath(href: string): boolean {
  return (
    !ALWAYS_ALLOWED_CUSTOM_PATHS.has(href) &&
    !SYSTEM_ONLY_EXCLUDED_CUSTOM_PATHS.has(href)
  );
}

export const PERMISSION_TREE: PermissionSectionOption[] = NAV.map((s) => ({
  title: s.title,
  groups: s.items
    .filter((g) => !(g.href && !isAssignablePath(g.href)))
    .map((g) => {
      const rawChildren = g.href
        ? [{ label: g.label, href: g.href }]
        : (g.children ?? []).filter((c) => !c.hidden && isAssignablePath(c.href));
      return {
        key: `${s.title}::${g.label}`,
        label: g.label,
        icon: g.icon,
        children: rawChildren.map((c) => ({ label: c.label, href: c.href })),
      };
    })
    .filter((g) => g.children.length > 0),
})).filter((s) => s.groups.length > 0);

export const ALL_ASSIGNABLE_PATHS: string[] = PERMISSION_TREE.flatMap((s) =>
  s.groups.flatMap((g) => g.children.map((c) => c.href)),
);

export const PERMISSION_ACTIONS = ["VIEW", "UPDATE", "DELETE"] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

const PERMISSION_ACTION_SET = new Set<string>(PERMISSION_ACTIONS);

const ASSIGNABLE_PATH_SET = new Set<string>(ALL_ASSIGNABLE_PATHS);

export function parsePermissionEntry(
  raw: string,
): { href: string; action: PermissionAction | "ALL" } | null {
  const cleaned = typeof raw === "string" ? raw.trim() : "";
  if (!cleaned) return null;
  const colonIdx = cleaned.lastIndexOf(":");
  if (colonIdx > 0) {
    const href = cleaned.slice(0, colonIdx);
    const action = cleaned.slice(colonIdx + 1).toUpperCase();
    if (ASSIGNABLE_PATH_SET.has(href) && PERMISSION_ACTION_SET.has(action)) {
      return { href, action: action as PermissionAction };
    }
    return null;
  }
  if (ASSIGNABLE_PATH_SET.has(cleaned)) {
    return { href: cleaned, action: "ALL" };
  }
  return null;
}

export function buildPathActionMap(
  entries: readonly string[],
): Map<string, Set<PermissionAction>> {
  const map = new Map<string, Set<PermissionAction>>();
  for (const entry of entries) {
    const parsed = parsePermissionEntry(entry);
    if (!parsed) continue;
    let set = map.get(parsed.href);
    if (!set) {
      set = new Set<PermissionAction>();
      map.set(parsed.href, set);
    }
    if (parsed.action === "ALL") {
      set.add("VIEW");
      set.add("UPDATE");
      set.add("DELETE");
    } else {
      set.add("VIEW");
      set.add(parsed.action);
    }
  }
  return map;
}

export function serializePathActionMap(
  map: Map<string, Set<PermissionAction>>,
): string[] {
  const out: string[] = [];
  for (const href of ALL_ASSIGNABLE_PATHS) {
    const actions = map.get(href);
    if (!actions || actions.size === 0) continue;
    const hasView = actions.has("VIEW") || actions.has("UPDATE") || actions.has("DELETE");
    if (!hasView) continue;
    const hasUpdate = actions.has("UPDATE");
    const hasDelete = actions.has("DELETE");
    if (hasUpdate && hasDelete) {
      // Shorthand full access (VIEW + UPDATE + DELETE), backward-compatible with legacy rows
      out.push(href);
    } else {
      out.push(`${href}:VIEW`);
      if (hasUpdate) out.push(`${href}:UPDATE`);
      if (hasDelete) out.push(`${href}:DELETE`);
    }
  }
  return out;
}

export function extractAllowedBasePaths(entries: readonly string[]): string[] {
  const map = buildPathActionMap(entries);
  return ALL_ASSIGNABLE_PATHS.filter((href) => (map.get(href)?.size ?? 0) > 0);
}

export function summarizePermissionActions(entries: readonly string[]): {
  modules: number;
  view: number;
  update: number;
  del: number;
} {
  const map = buildPathActionMap(entries);
  let modules = 0;
  let view = 0;
  let update = 0;
  let del = 0;
  for (const set of map.values()) {
    if (set.size === 0) continue;
    modules += 1;
    if (set.has("VIEW")) view += 1;
    if (set.has("UPDATE")) update += 1;
    if (set.has("DELETE")) del += 1;
  }
  return { modules, view, update, del };
}

export function filterPermissionEntriesByRestricted(
  entries: readonly string[],
  restrictedPaths: ReadonlySet<string>,
): string[] {
  const map = buildPathActionMap(entries);
  for (const href of restrictedPaths) {
    map.delete(href);
  }
  return serializePathActionMap(map);
}

export function sanitizeAllowedPaths(paths: readonly string[]): string[] {
  return serializePathActionMap(buildPathActionMap(paths));
}

export function encodeAllowedPathsMask(paths: readonly string[]): string {
  const byteCount = Math.ceil(ALL_ASSIGNABLE_PATHS.length / 8);
  const bytes = new Uint8Array(byteCount);
  const set = new Set(extractAllowedBasePaths(paths));
  for (let i = 0; i < ALL_ASSIGNABLE_PATHS.length; i += 1) {
    if (set.has(ALL_ASSIGNABLE_PATHS[i])) {
      bytes[i >> 3] |= 1 << (i & 7);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function decodeAllowedPathsMask(mask: string | null | undefined): string[] {
  if (!mask || mask.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(mask)) {
    return [];
  }
  const byteCount = mask.length / 2;
  const bytes = new Uint8Array(byteCount);
  for (let i = 0; i < byteCount; i += 1) {
    bytes[i] = Number.parseInt(mask.slice(i * 2, i * 2 + 2), 16);
  }
  const out: string[] = [];
  const bitLimit = Math.min(ALL_ASSIGNABLE_PATHS.length, byteCount * 8);
  for (let i = 0; i < bitLimit; i += 1) {
    if ((bytes[i >> 3] & (1 << (i & 7))) !== 0) {
      out.push(ALL_ASSIGNABLE_PATHS[i]);
    }
  }
  return out;
}

function hasCustomAccess(actor: AccessActor): boolean {
  if (typeof actor === "string" || actor.role === "SUPER_ADMIN") return false;
  return (
    (typeof actor.customRoleId === "number" && actor.customRoleId > 0) ||
    Array.isArray(actor.customAllowedPaths)
  );
}

const allowedLeaf = (
  actor: AccessActor,
  href: string,
  roles: readonly Role[],
  action: PermissionAction = "VIEW",
): boolean => {
  if (typeof actor === "string") {
    return actor === "SUPER_ADMIN" || roles.includes(actor);
  }
  if (actor.role === "SUPER_ADMIN") return true;
  if (hasCustomAccess(actor)) {
    if (ALWAYS_ALLOWED_CUSTOM_PATHS.has(href)) return true;
    const actionMap = buildPathActionMap(actor.customAllowedPaths ?? []);
    return actionMap.get(href)?.has(action) ?? false;
  }
  return roles.includes(actor.role);
};

/** Granular permission check for VIEW / UPDATE / DELETE on any route. */
export function canPerform(
  actor: AccessActor,
  pathname: string,
  action: PermissionAction,
): boolean {
  const l = findLeaf(pathname);
  if (!l) {
    return (typeof actor === "string" ? actor : actor.role) === "SUPER_ADMIN";
  }
  return allowedLeaf(actor, l.href, l.roles, action);
}

/** Default-deny: paths outside the nav map are open to SUPER_ADMIN only. */
export function canAccess(actor: AccessActor, pathname: string): boolean {
  return canPerform(actor, pathname, "VIEW");
}

/** Sidebar tree filtered for a role or custom role (hidden entries and empty groups removed). */
export function navFor(actor: AccessActor): NavSection[] {
  return NAV.map((s) => ({
    title: s.title,
    items: s.items
      .map((g) =>
        g.children
          ? {
              ...g,
              children: g.children.filter(
                (c) => !c.hidden && allowedLeaf(actor, c.href, c.roles),
              ),
            }
          : g,
      )
      .filter((g) =>
        g.children
          ? g.children.length > 0
          : g.href
            ? allowedLeaf(actor, g.href, g.roles ?? [])
            : false,
      ),
  })).filter((s) => s.items.length > 0);
}

export function homeForActor(actor: AccessActor): string {
  if (typeof actor === "string" || !hasCustomAccess(actor)) {
    return homeFor(typeof actor === "string" ? actor : actor.role);
  }
  const allowedSet = new Set(extractAllowedBasePaths(actor.customAllowedPaths ?? []));
  if (allowedSet.has("/dashboard")) return "/dashboard";
  for (const p of ALL_ASSIGNABLE_PATHS) {
    if (allowedSet.has(p)) return p;
  }
  return "/profile";
}

export function roleDisplayName(actor: AccessActor): string {
  if (typeof actor === "string") return ROLE_LABEL[actor];
  if (actor.customRoleId && actor.customRoleName) {
    return actor.customRoleName;
  }
  if (Array.isArray(actor.customAllowedPaths)) {
    return "Akses Khusus";
  }
  return ROLE_LABEL[actor.role];
}
