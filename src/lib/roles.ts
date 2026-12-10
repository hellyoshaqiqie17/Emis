// 20 roles, same set and labels as the reference system (/users role filter).
export const ROLES = [
  "SUPER_ADMIN",
  "ADMIN_YAYASAN",
  "KETUA_YAYASAN",
  "DIREKTUR",
  "BENDAHARA_YAYASAN",
  "KEPALA_SEKOLAH",
  "ADMIN_LEMBAGA",
  "TATA_USAHA",
  "BENDAHARA_LEMBAGA",
  "SARPRAS",
  "SATPAM",
  "ADMIN_PESANTREN",
  "USTADZ",
  "GURU",
  "WALI_KELAS",
  "BK",
  "PUSTAKAWAN",
  "SISWA",
  "CALON_SISWA",
  "ORANG_TUA",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin (IT)",
  ADMIN_YAYASAN: "Admin Yayasan",
  KETUA_YAYASAN: "Ketua Yayasan",
  DIREKTUR: "Direktur",
  BENDAHARA_YAYASAN: "Bendahara Yayasan",
  KEPALA_SEKOLAH: "Kepala Sekolah",
  ADMIN_LEMBAGA: "Admin Lembaga",
  TATA_USAHA: "Tata Usaha",
  BENDAHARA_LEMBAGA: "Bendahara Lembaga",
  SARPRAS: "Sarpras",
  SATPAM: "Satpam / Security",
  ADMIN_PESANTREN: "Admin Operasional Unit",
  USTADZ: "Pengajar Khusus",
  GURU: "Guru / Pengajar",
  WALI_KELAS: "Wali Kelas",
  BK: "Bimbingan Konseling",
  PUSTAKAWAN: "Pustakawan",
  SISWA: "Siswa",
  CALON_SISWA: "Calon Siswa",
  ORANG_TUA: "Orang Tua / Wali",
};

// Roles that work across every school of the foundation (school_id = null).
export const GLOBAL_ROLES: readonly Role[] = [
  "SUPER_ADMIN",
  "ADMIN_YAYASAN",
  "KETUA_YAYASAN",
  "DIREKTUR",
  "BENDAHARA_YAYASAN",
];

export const isGlobalRole = (role: Role) => GLOBAL_ROLES.includes(role);

// Who may create/edit user accounts. ADMIN_LEMBAGA is limited to its own school
// and to non-global roles (enforced in the users actions).
export const USER_MANAGERS: readonly Role[] = ["SUPER_ADMIN", "ADMIN_YAYASAN", "ADMIN_LEMBAGA"];
export const SCHOOL_MANAGERS: readonly Role[] = ["SUPER_ADMIN", "ADMIN_YAYASAN"];

const PORTAL_HOME: Partial<Record<Role, string>> = {
  GURU: "/guru/lms",
  USTADZ: "/guru/lms",
  WALI_KELAS: "/guru/lms",
  SISWA: "/area-siswa/belajar",
  ORANG_TUA: "/orangtua/dashboard",
  CALON_SISWA: "/portal-ppdb/dashboard",
};

export const homeFor = (role: Role) => PORTAL_HOME[role] ?? "/dashboard";
