"use server";

import bcrypt from "bcryptjs";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canPerform } from "@/lib/nav";
import { isGlobalRole, USER_MANAGERS, type Role } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { generateTempPassword, positiveIntId, safePgError } from "@/lib/security";
import { requireUser, type CurrentUser } from "@/lib/session";

export type PeopleResult = { ok: boolean; message: string };

const PRIVILEGED_STAFF_ROLES = new Set<Role>([
  "SUPER_ADMIN",
  "ADMIN_YAYASAN",
  "KETUA_YAYASAN",
  "DIREKTUR",
  "BENDAHARA_YAYASAN",
  "KEPALA_SEKOLAH",
  "ADMIN_LEMBAGA",
  "BENDAHARA_LEMBAGA",
]);

function isUserManager(role: Role): boolean {
  return (USER_MANAGERS as readonly string[]).includes(role);
}

function canManageStaffRole(actor: CurrentUser, targetRole: Role): boolean {
  if (targetRole === "SUPER_ADMIN") return actor.role === "SUPER_ADMIN";
  if (isGlobalRole(targetRole)) return isGlobalRole(actor.role) && isUserManager(actor.role);
  if (PRIVILEGED_STAFF_ROLES.has(targetRole)) return isUserManager(actor.role);
  return true;
}

// ==================== 1. BUKU INDUK SISWA ====================

const studentSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  classroomId: z.preprocess(
    (v) => (v === "" || v === "NONE" || !v ? null : Number(v)),
    z.number().int().positive().nullable(),
  ),
  name: z.string().trim().min(2, "Nama lengkap siswa minimal 2 karakter."),
  nis: z.string().trim().min(2, "NIS wajib diisi.").max(32),
  nisn: z.string().trim().max(32).optional().or(z.literal("")),
  gender: z.enum(schema.GENDERS),
  birthPlace: z.string().trim().optional().or(z.literal("")),
  birthDate: z.string().trim().optional().or(z.literal("")),
  religion: z.string().trim().optional().or(z.literal("")),
  familyStatus: z.string().trim().optional().or(z.literal("")),
  childOrder: z.preprocess(
    (v) => (v === "" || !v ? null : Number(v)),
    z.number().int().min(1).max(20).nullable(),
  ),
  address: z.string().trim().optional().or(z.literal("")),
  previousSchool: z.string().trim().optional().or(z.literal("")),
  entryYear: z.string().trim().optional().or(z.literal("")),
  entryDate: z.string().trim().optional().or(z.literal("")),
  acceptedGrade: z.string().trim().optional().or(z.literal("")),
  fatherName: z.string().trim().optional().or(z.literal("")),
  fatherJob: z.string().trim().optional().or(z.literal("")),
  motherName: z.string().trim().optional().or(z.literal("")),
  motherJob: z.string().trim().optional().or(z.literal("")),
  parentAddress: z.string().trim().optional().or(z.literal("")),
  guardianName: z.string().trim().min(2, "Nama wali wajib diisi."),
  guardianWhatsapp: z.string().trim().min(6, "No. WhatsApp wali wajib diisi.").max(32),
  guardianJob: z.string().trim().optional().or(z.literal("")),
  guardianAddress: z.string().trim().optional().or(z.literal("")),
  status: z.enum(schema.STUDENT_STATUSES).default("AKTIF"),
  sppSubsidyPercent: z.coerce.number().int().min(0).max(100).default(0),
  hasDocKk: z.boolean().default(false),
  hasDocIjazah: z.boolean().default(false),
  hasDocSkl: z.boolean().default(false),
  rfid: z.string().trim().max(64).optional().or(z.literal("")),
});

const csvStudentRowSchema = z.object({
  nama_lengkap: z.string().trim().min(2).max(120),
  nis: z.string().trim().min(2).max(32),
  nisn: z.string().trim().max(32).optional(),
  jk: z.string().trim().max(8).optional(),
  nama_wali: z.string().trim().max(120).optional(),
  whatsapp_wali: z.string().trim().max(32).optional(),
  rfid: z.string().trim().max(64).optional(),
});

async function assertClassroomInSchool(classroomId: number | null, schoolId: number): Promise<boolean> {
  if (classroomId === null) return true;
  const [cls] = await db
    .select({ id: schema.classrooms.id })
    .from(schema.classrooms)
    .where(and(eq(schema.classrooms.id, classroomId), eq(schema.classrooms.schoolId, schoolId)))
    .limit(1);
  return Boolean(cls);
}

export async function createStudentAction(input: unknown): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/siswa", "UPDATE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin menambah siswa (UPDATE)." };
  }

  const parsed = studentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data siswa tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(current, d.schoolId)) {
    return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
  }

  try {
    if (!(await assertClassroomInSchool(d.classroomId, d.schoolId))) {
      return { ok: false, message: "Rombel/kelas tidak valid untuk unit sekolah ini." };
    }

    const cleanNis = d.nis.trim();
    const [dupNis] = await db
      .select({ id: schema.studentProfiles.id })
      .from(schema.studentProfiles)
      .where(
        and(
          eq(schema.studentProfiles.schoolId, d.schoolId),
          sql`lower(trim(${schema.studentProfiles.nis})) = lower(${cleanNis})`,
        ),
      )
      .limit(1);
    if (dupNis) {
      return {
        ok: false,
        message: `NIS ${cleanNis} sudah terdaftar pada unit sekolah ini.`,
      };
    }

    const username = `nis_${cleanNis.toLowerCase().replace(/[^a-z0-9._-]/g, "")}`;
    const [dupUser] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.username, username))
      .limit(1);
    if (dupUser) {
      return { ok: false, message: `Siswa dengan NIS ${d.nis} (username ${username}) sudah terdaftar.` };
    }

    const rfidVal = d.rfid || null;
    if (rfidVal) {
      const [dupRfid] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.rfid, rfidVal))
        .limit(1);
      if (dupRfid) {
        return { ok: false, message: `Kartu RFID "${rfidVal}" sudah terpasang ke pengguna lain.` };
      }
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const createdUser = await db.transaction(async (tx) => {
      const [u] = await tx
        .insert(schema.users)
        .values({
          name: d.name,
          username,
          passwordHash,
          role: "SISWA",
          schoolId: d.schoolId,
          rfid: rfidVal,
          phone: d.guardianWhatsapp,
          isActive: d.status === "AKTIF",
        })
        .returning();

      await tx.insert(schema.studentProfiles).values({
        userId: u.id,
        schoolId: d.schoolId,
        classroomId: d.classroomId,
        nis: d.nis,
        nisn: d.nisn || null,
        gender: d.gender,
        birthPlace: d.birthPlace || null,
        birthDate: d.birthDate || null,
        religion: d.religion || null,
        familyStatus: d.familyStatus || null,
        childOrder: d.childOrder,
        address: d.address || null,
        previousSchool: d.previousSchool || null,
        entryYear: d.entryYear || null,
        entryDate: d.entryDate || null,
        acceptedGrade: d.acceptedGrade || null,
        fatherName: d.fatherName || null,
        fatherJob: d.fatherJob || null,
        motherName: d.motherName || null,
        motherJob: d.motherJob || null,
        parentAddress: d.parentAddress || null,
        guardianName: d.guardianName,
        guardianWhatsapp: d.guardianWhatsapp,
        guardianJob: d.guardianJob || null,
        guardianAddress: d.guardianAddress || null,
        status: d.status,
        sppSubsidyPercent: d.sppSubsidyPercent,
        hasDocKk: d.hasDocKk,
        hasDocIjazah: d.hasDocIjazah,
        hasDocSkl: d.hasDocSkl,
      });

      return u;
    });

    await recordAudit({
      userId: current.id,
      schoolId: d.schoolId,
      action: "CREATE_STUDENT",
      entity: "student_profiles",
      entityId: createdUser.id,
      meta: { nis: d.nis, name: d.name },
    });

    revalidatePath("/master/siswa");
    revalidatePath("/dashboard");
    revalidatePath("/area-siswa/belajar");
    return {
      ok: true,
      message: `Siswa "${d.name}" (NIS ${d.nis}) didaftarkan. Dapat login Portal Siswa menggunakan NIS & Nama Wali ("${d.guardianName}").`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateStudentAction(profileId: number, input: unknown): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/siswa", "UPDATE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin mengubah data siswa (UPDATE)." };
  }
  const idCheck = positiveIntId.safeParse(profileId);
  if (!idCheck.success) return { ok: false, message: "ID siswa tidak valid." };

  const parsed = studentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  const d = parsed.data;

  try {
    const [existing] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, profileId))
      .limit(1);
    if (!existing) return { ok: false, message: "Data siswa tidak ditemukan." };
    if (!canWriteSchool(current, existing.schoolId)) {
      return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
    }

    // Prevent cross-tenant transfer by unit-scoped actors (DEF-003)
    const targetSchoolId = isGlobalRole(current.role) ? d.schoolId : existing.schoolId;
    if (!canWriteSchool(current, targetSchoolId)) {
      return { ok: false, message: "Sekolah tujuan di luar cakupan akses Anda." };
    }
    if (!isGlobalRole(current.role) && d.schoolId !== existing.schoolId) {
      return { ok: false, message: "Anda tidak dapat memindahkan siswa ke unit sekolah lain." };
    }

    if (!(await assertClassroomInSchool(d.classroomId, targetSchoolId))) {
      return { ok: false, message: "Rombel/kelas tidak valid untuk unit sekolah ini." };
    }

    const cleanNis = d.nis.trim();
    const [dupNis] = await db
      .select({ id: schema.studentProfiles.id })
      .from(schema.studentProfiles)
      .where(
        and(
          eq(schema.studentProfiles.schoolId, targetSchoolId),
          sql`lower(trim(${schema.studentProfiles.nis})) = lower(${cleanNis})`,
          ne(schema.studentProfiles.id, profileId),
        ),
      )
      .limit(1);
    if (dupNis) {
      return {
        ok: false,
        message: `NIS ${cleanNis} sudah terdaftar pada unit sekolah ini.`,
      };
    }

    const rfidVal = d.rfid || null;
    if (rfidVal) {
      const [dupRfid] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.rfid, rfidVal), ne(schema.users.id, existing.userId)))
        .limit(1);
      if (dupRfid) return { ok: false, message: `RFID "${rfidVal}" sudah digunakan akun lain.` };
    }

    const nextActive = d.status === "AKTIF";
    const rotateToken = !nextActive || targetSchoolId !== existing.schoolId;

    await db.transaction(async (tx) => {
      await tx
        .update(schema.users)
        .set({
          name: d.name,
          schoolId: targetSchoolId,
          rfid: rfidVal,
          phone: d.guardianWhatsapp,
          isActive: nextActive,
          ...(rotateToken ? { tokenVersion: sql`${schema.users.tokenVersion} + 1` } : {}),
        })
        .where(eq(schema.users.id, existing.userId));

      await tx
        .update(schema.studentProfiles)
        .set({
          schoolId: targetSchoolId,
          classroomId: d.classroomId,
          nis: d.nis,
          nisn: d.nisn || null,
          gender: d.gender,
          birthPlace: d.birthPlace || null,
          birthDate: d.birthDate || null,
          religion: d.religion || null,
          familyStatus: d.familyStatus || null,
          childOrder: d.childOrder,
          address: d.address || null,
          previousSchool: d.previousSchool || null,
          entryYear: d.entryYear || null,
          entryDate: d.entryDate || null,
          acceptedGrade: d.acceptedGrade || null,
          fatherName: d.fatherName || null,
          fatherJob: d.fatherJob || null,
          motherName: d.motherName || null,
          motherJob: d.motherJob || null,
          parentAddress: d.parentAddress || null,
          guardianName: d.guardianName,
          guardianWhatsapp: d.guardianWhatsapp,
          guardianJob: d.guardianJob || null,
          guardianAddress: d.guardianAddress || null,
          status: d.status,
          sppSubsidyPercent: d.sppSubsidyPercent,
          hasDocKk: d.hasDocKk,
          hasDocIjazah: d.hasDocIjazah,
          hasDocSkl: d.hasDocSkl,
        })
        .where(eq(schema.studentProfiles.id, profileId));
    });

    await recordAudit({
      userId: current.id,
      schoolId: targetSchoolId,
      action: "UPDATE_STUDENT",
      entity: "student_profiles",
      entityId: profileId,
      meta: { nis: d.nis, status: d.status, schoolId: targetSchoolId },
    });

    revalidatePath("/master/siswa");
    revalidatePath("/dashboard");
    revalidatePath("/area-siswa/belajar");
    return { ok: true, message: `Data siswa "${d.name}" diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteStudentAction(profileId: number): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/siswa", "DELETE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin menghapus siswa (DELETE)." };
  }
  const idCheck = positiveIntId.safeParse(profileId);
  if (!idCheck.success) return { ok: false, message: "ID siswa tidak valid." };

  try {
    const [existing] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, profileId))
      .limit(1);
    if (!existing) return { ok: false, message: "Data tidak ditemukan." };
    if (!canWriteSchool(current, existing.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    await db.delete(schema.users).where(eq(schema.users.id, existing.userId));

    await recordAudit({
      userId: current.id,
      schoolId: existing.schoolId,
      action: "DELETE_STUDENT",
      entity: "student_profiles",
      entityId: profileId,
      meta: { nis: existing.nis },
    });

    revalidatePath("/master/siswa");
    revalidatePath("/dashboard");
    return { ok: true, message: "Data induk & akun siswa dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function importStudentsCsvAction(
  schoolId: number,
  rows: Array<{
    nama_lengkap: string;
    nis: string;
    nisn?: string;
    jk?: string;
    nama_wali?: string;
    whatsapp_wali?: string;
    rfid?: string;
  }>,
): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/siswa", "UPDATE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin impor siswa (UPDATE)." };
  }
  const sidCheck = positiveIntId.safeParse(schoolId);
  if (!sidCheck.success || !canWriteSchool(current, sidCheck.data)) {
    return { ok: false, message: "Tidak ada izin impor siswa untuk lembaga ini." };
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, message: "Data CSV kosong." };
  }
  if (rows.length > 500) {
    return { ok: false, message: "Maksimal 500 baris per impor CSV." };
  }

  try {
    const validRows = [];
    for (const raw of rows) {
      const parsed = csvStudentRowSchema.safeParse(raw);
      if (parsed.success) validRows.push(parsed.data);
    }
    if (validRows.length === 0) {
      return { ok: false, message: "Tidak ada baris siswa valid dalam CSV." };
    }

    // Hash passwords outside DB transaction to avoid holding locks during bcrypt
    const prepared = await Promise.all(
      validRows.map(async (r) => {
        const nis = r.nis.trim();
        const username = `nis_${nis.toLowerCase().replace(/[^a-z0-9._-]/g, "")}`;
        const hash = await bcrypt.hash(generateTempPassword(), 10);
        return {
          ...r,
          nis,
          username,
          rfid: r.rfid?.trim() || null,
          hash,
        };
      }),
    );

    const inserted = await db.transaction(async (tx) => {
      let count = 0;
      const seenNis = new Set<string>();
      const seenUsernames = new Set<string>();
      const seenRfids = new Set<string>();

      for (const r of prepared) {
        const normNis = r.nis.trim().toLowerCase();
        if (!normNis || seenNis.has(normNis)) continue;
        seenNis.add(normNis);

        const [dupNis] = await tx
          .select({ id: schema.studentProfiles.id })
          .from(schema.studentProfiles)
          .where(
            and(
              eq(schema.studentProfiles.schoolId, sidCheck.data),
              sql`lower(trim(${schema.studentProfiles.nis})) = ${normNis}`,
            ),
          )
          .limit(1);
        if (dupNis) continue;

        if (seenUsernames.has(r.username)) continue;
        seenUsernames.add(r.username);

        const [exists] = await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.username, r.username))
          .limit(1);
        if (exists) continue;

        let rfidVal = r.rfid;
        if (rfidVal) {
          if (seenRfids.has(rfidVal)) {
            rfidVal = null;
          } else {
            const [dupRfid] = await tx
              .select({ id: schema.users.id })
              .from(schema.users)
              .where(eq(schema.users.rfid, rfidVal))
              .limit(1);
            if (dupRfid) rfidVal = null;
            else seenRfids.add(rfidVal);
          }
        }

        const [u] = await tx
          .insert(schema.users)
          .values({
            name: r.nama_lengkap,
            username: r.username,
            passwordHash: r.hash,
            role: "SISWA",
            schoolId: sidCheck.data,
            rfid: rfidVal,
            phone: r.whatsapp_wali?.trim() || "08120000000",
            isActive: true,
          })
          .returning();

        await tx.insert(schema.studentProfiles).values({
          userId: u.id,
          schoolId: sidCheck.data,
          nis: r.nis,
          nisn: r.nisn?.trim() || null,
          gender: r.jk?.trim().toUpperCase() === "P" ? "P" : "L",
          guardianName: r.nama_wali?.trim() || "Orang Tua/Wali",
          guardianWhatsapp: r.whatsapp_wali?.trim() || "08120000000",
          status: "AKTIF",
        });
        count++;
      }
      return count;
    });

    await recordAudit({
      userId: current.id,
      schoolId: sidCheck.data,
      action: "IMPORT_STUDENTS_CSV",
      entity: "student_profiles",
      meta: { submitted: rows.length, inserted },
    });

    revalidatePath("/master/siswa");
    revalidatePath("/dashboard");
    revalidatePath("/area-siswa/belajar");
    return {
      ok: true,
      message: `${inserted} data siswa berhasil diimpor dan otomatis aktif di Portal Siswa (login dengan NIS & Nama Wali).`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. DIREKTORI PTK (GURU & STAFF) ====================

const POSITION_TO_ROLE: Record<string, Role> = {
  "Guru Mata Pelajaran": "GURU",
  "Wali Kelas": "WALI_KELAS",
  "Guru BK / Konselor": "BK",
  "Kepala Sekolah": "KEPALA_SEKOLAH",
  "Wakil Kepala Sekolah": "KEPALA_SEKOLAH",
  "Tata Usaha (TU)": "TATA_USAHA",
  "Kepala TU": "TATA_USAHA",
  "Bendahara Sekolah": "BENDAHARA_LEMBAGA",
  "Admin / Operator Sekolah": "ADMIN_LEMBAGA",
  Pustakawan: "PUSTAKAWAN",
  "Sarana Prasarana (Sarpras)": "SARPRAS",
  "Satpam / Keamanan": "SATPAM",
};

const staffSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  frontTitle: z.string().trim().max(32).optional().or(z.literal("")),
  name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter."),
  backTitle: z.string().trim().max(32).optional().or(z.literal("")),
  nip: z.string().trim().max(32).optional().or(z.literal("")),
  nuptk: z.string().trim().max(32).optional().or(z.literal("")),
  gender: z.enum(schema.GENDERS),
  birthPlace: z.string().trim().optional().or(z.literal("")),
  birthDate: z.string().trim().optional().or(z.literal("")),
  email: z.string().trim().email("Email login tidak valid."),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
  address: z.string().trim().optional().or(z.literal("")),
  education: z.string().trim().optional().or(z.literal("")),
  rankGrade: z.string().trim().optional().or(z.literal("")),
  childrenCount: z.coerce.number().int().min(0).max(20).default(0),
  skNumber: z.string().trim().optional().or(z.literal("")),
  skDate: z.string().trim().optional().or(z.literal("")),
  skValidUntil: z.string().trim().optional().or(z.literal("")),
  employmentStatus: z.enum(schema.EMPLOYMENT_STATUSES),
  positionTitle: z.string().trim().min(2),
  schoolStatus: z.enum(["INDUK", "NON_INDUK"]).default("INDUK"),
  joinDate: z.string().trim().min(4, "Tanggal mulai tugas wajib diisi."),
  rfid: z.string().trim().max(64).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
  notes: z.string().trim().optional().or(z.literal("")),
});

export async function createStaffAction(input: unknown): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/guru", "UPDATE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin menambah PTK (UPDATE)." };
  }
  const parsed = staffSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data pegawai tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(current, d.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  const mappedRole: Role = POSITION_TO_ROLE[d.positionTitle] ?? "GURU";
  if (!canManageStaffRole(current, mappedRole)) {
    return {
      ok: false,
      message: "Hanya Admin Yayasan / Admin Lembaga yang dapat menetapkan jabatan pimpinan, bendahara, atau admin.",
    };
  }

  try {
    const email = d.email.toLowerCase();
    const baseUser = email.split("@")[0].replace(/[^a-z0-9._-]/g, "") || "ptk";
    const username = `${baseUser}_${Math.floor(1000 + Math.random() * 9000)}`;

    const [dupEmail] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    if (dupEmail) return { ok: false, message: `Email "${email}" sudah terdaftar.` };

    const rfidVal = d.rfid || null;
    if (rfidVal) {
      const [dupRfid] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.rfid, rfidVal))
        .limit(1);
      if (dupRfid) return { ok: false, message: `RFID "${rfidVal}" sudah terpasang ke akun lain.` };
    }

    const displayName = [d.frontTitle, d.name, d.backTitle].filter(Boolean).join(" ");
    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const createdUser = await db.transaction(async (tx) => {
      const [u] = await tx
        .insert(schema.users)
        .values({
          name: displayName,
          username,
          email,
          passwordHash,
          role: mappedRole,
          schoolId: d.schoolId,
          rfid: rfidVal,
          phone: d.phone || null,
          isActive: d.isActive,
        })
        .returning();

      await tx.insert(schema.staffProfiles).values({
        userId: u.id,
        schoolId: d.schoolId,
        frontTitle: d.frontTitle || null,
        backTitle: d.backTitle || null,
        nip: d.nip || null,
        nuptk: d.nuptk || null,
        gender: d.gender,
        birthPlace: d.birthPlace || null,
        birthDate: d.birthDate || null,
        address: d.address || null,
        education: d.education || null,
        rankGrade: d.rankGrade || null,
        childrenCount: d.childrenCount,
        skNumber: d.skNumber || null,
        skDate: d.skDate || null,
        skValidUntil: d.skValidUntil || null,
        employmentStatus: d.employmentStatus,
        positionTitle: d.positionTitle,
        schoolStatus: d.schoolStatus,
        joinDate: d.joinDate,
        notes: d.notes || null,
      });

      return u;
    });

    await recordAudit({
      userId: current.id,
      schoolId: d.schoolId,
      action: "CREATE_STAFF",
      entity: "staff_profiles",
      entityId: createdUser.id,
      meta: { email, role: mappedRole },
    });

    revalidatePath("/master/guru");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Pegawai "${displayName}" ditambahkan. Sandi sementara (catat sekali): ${tempPassword}`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateStaffAction(profileId: number, input: unknown): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/guru", "UPDATE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin mengubah data PTK (UPDATE)." };
  }
  const idCheck = positiveIntId.safeParse(profileId);
  if (!idCheck.success) return { ok: false, message: "ID pegawai tidak valid." };

  const parsed = staffSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  const d = parsed.data;

  try {
    const [existingRow] = await db
      .select({
        profile: schema.staffProfiles,
        userRole: schema.users.role,
        userActive: schema.users.isActive,
      })
      .from(schema.staffProfiles)
      .innerJoin(schema.users, eq(schema.staffProfiles.userId, schema.users.id))
      .where(eq(schema.staffProfiles.id, profileId))
      .limit(1);

    if (!existingRow) return { ok: false, message: "Pegawai tidak ditemukan." };
    const existing = existingRow.profile;

    if (!canWriteSchool(current, existing.schoolId)) {
      return { ok: false, message: "Di luar cakupan akses Anda." };
    }

    // Prevent cross-tenant reassignment by unit-scoped actors (DEF-003)
    const targetSchoolId = isGlobalRole(current.role) ? d.schoolId : existing.schoolId;
    if (!canWriteSchool(current, targetSchoolId)) {
      return { ok: false, message: "Lembaga tujuan di luar cakupan akses Anda." };
    }
    if (!isGlobalRole(current.role) && d.schoolId !== existing.schoolId) {
      return { ok: false, message: "Anda tidak dapat memindahkan PTK ke unit sekolah lain." };
    }

    const mappedRole: Role = POSITION_TO_ROLE[d.positionTitle] ?? "GURU";

    // Block self-escalation or role tampering (DEF-004)
    if (existing.userId === current.id && mappedRole !== existingRow.userRole) {
      return { ok: false, message: "Anda tidak dapat mengubah peran akun Anda sendiri." };
    }
    if (existing.userId === current.id && !d.isActive) {
      return { ok: false, message: "Anda tidak dapat menonaktifkan akun Anda sendiri." };
    }
    if (
      !canManageStaffRole(current, existingRow.userRole) ||
      !canManageStaffRole(current, mappedRole)
    ) {
      return {
        ok: false,
        message: "Anda tidak berwenang mengubah data/jabatan akun pimpinan, bendahara, atau admin.",
      };
    }

    const email = d.email.toLowerCase();
    const rfidVal = d.rfid || null;

    const [dupEmail] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(eq(schema.users.email, email), ne(schema.users.id, existing.userId)))
      .limit(1);
    if (dupEmail) return { ok: false, message: `Email "${email}" sudah digunakan.` };

    if (rfidVal) {
      const [dupRfid] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.rfid, rfidVal), ne(schema.users.id, existing.userId)))
        .limit(1);
      if (dupRfid) return { ok: false, message: `RFID "${rfidVal}" sudah digunakan.` };
    }

    const displayName = [d.frontTitle, d.name, d.backTitle].filter(Boolean).join(" ");
    const rotateToken =
      mappedRole !== existingRow.userRole ||
      d.isActive !== existingRow.userActive ||
      targetSchoolId !== existing.schoolId;

    await db.transaction(async (tx) => {
      await tx
        .update(schema.users)
        .set({
          name: displayName,
          email,
          role: mappedRole,
          schoolId: targetSchoolId,
          rfid: rfidVal,
          phone: d.phone || null,
          isActive: d.isActive,
          ...(rotateToken ? { tokenVersion: sql`${schema.users.tokenVersion} + 1` } : {}),
        })
        .where(eq(schema.users.id, existing.userId));

      await tx
        .update(schema.staffProfiles)
        .set({
          schoolId: targetSchoolId,
          frontTitle: d.frontTitle || null,
          backTitle: d.backTitle || null,
          nip: d.nip || null,
          nuptk: d.nuptk || null,
          gender: d.gender,
          birthPlace: d.birthPlace || null,
          birthDate: d.birthDate || null,
          address: d.address || null,
          education: d.education || null,
          rankGrade: d.rankGrade || null,
          childrenCount: d.childrenCount,
          skNumber: d.skNumber || null,
          skDate: d.skDate || null,
          skValidUntil: d.skValidUntil || null,
          employmentStatus: d.employmentStatus,
          positionTitle: d.positionTitle,
          schoolStatus: d.schoolStatus,
          joinDate: d.joinDate,
          notes: d.notes || null,
        })
        .where(eq(schema.staffProfiles.id, profileId));
    });

    await recordAudit({
      userId: current.id,
      schoolId: targetSchoolId,
      action: "UPDATE_STAFF",
      entity: "staff_profiles",
      entityId: profileId,
      meta: { email, role: mappedRole, previousRole: existingRow.userRole },
    });

    revalidatePath("/master/guru");
    revalidatePath("/dashboard");
    return { ok: true, message: `Data PTK "${displayName}" diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteStaffAction(profileId: number): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/guru", "DELETE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin menghapus PTK (DELETE)." };
  }
  const idCheck = positiveIntId.safeParse(profileId);
  if (!idCheck.success) return { ok: false, message: "ID pegawai tidak valid." };

  try {
    const [existingRow] = await db
      .select({
        profile: schema.staffProfiles,
        userRole: schema.users.role,
        username: schema.users.username,
      })
      .from(schema.staffProfiles)
      .innerJoin(schema.users, eq(schema.staffProfiles.userId, schema.users.id))
      .where(eq(schema.staffProfiles.id, profileId))
      .limit(1);

    if (!existingRow) return { ok: false, message: "Data tidak ditemukan." };
    const existing = existingRow.profile;

    if (!canWriteSchool(current, existing.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }
    if (existing.userId === current.id) {
      return { ok: false, message: "Tidak dapat menghapus akun sendiri." };
    }
    if (!canManageStaffRole(current, existingRow.userRole)) {
      return {
        ok: false,
        message: "Anda tidak berwenang menghapus akun pimpinan, bendahara, atau admin.",
      };
    }

    await db.delete(schema.users).where(eq(schema.users.id, existing.userId));

    await recordAudit({
      userId: current.id,
      schoolId: existing.schoolId,
      action: "DELETE_STAFF",
      entity: "staff_profiles",
      entityId: profileId,
      meta: { username: existingRow.username, role: existingRow.userRole },
    });

    revalidatePath("/master/guru");
    return { ok: true, message: "Data PTK & akun login dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. DATA ALUMNI ====================

const alumniSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  fullName: z.string().trim().min(2, "Nama alumni minimal 2 karakter."),
  nisn: z.string().trim().max(32).optional().or(z.literal("")),
  gender: z.enum(schema.GENDERS),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
  graduationYear: z.coerce.number().int().min(1980).max(2040),
  status: z.enum(schema.ALUMNI_STATUSES),
  institutionName: z.string().trim().optional().or(z.literal("")),
  roleOrMajor: z.string().trim().optional().or(z.literal("")),
});

export async function createAlumniAction(input: unknown): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/alumni", "UPDATE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin menambah alumni (UPDATE)." };
  }
  const parsed = alumniSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data alumni tidak valid." };
  }
  if (!canWriteSchool(current, parsed.data.schoolId)) {
    return { ok: false, message: "Di luar cakupan lembaga Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.alumni)
      .values({
        schoolId: parsed.data.schoolId,
        fullName: parsed.data.fullName,
        nisn: parsed.data.nisn || null,
        gender: parsed.data.gender,
        phone: parsed.data.phone || null,
        graduationYear: parsed.data.graduationYear,
        status: parsed.data.status,
        institutionName: parsed.data.institutionName || null,
        roleOrMajor: parsed.data.roleOrMajor || null,
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_ALUMNI",
      entity: "alumni",
      entityId: created.id,
      meta: { fullName: parsed.data.fullName },
    });

    revalidatePath("/master/alumni");
    return { ok: true, message: `Data alumni "${parsed.data.fullName}" berhasil disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteAlumniAction(id: number): Promise<PeopleResult> {
  const current = await requireUser();
  if (!canPerform(current, "/master/alumni", "DELETE")) {
    return { ok: false, message: "Role Anda tidak memiliki izin menghapus alumni (DELETE)." };
  }
  const idCheck = positiveIntId.safeParse(id);
  if (!idCheck.success) return { ok: false, message: "ID alumni tidak valid." };

  try {
    const [existing] = await db.select().from(schema.alumni).where(eq(schema.alumni.id, id)).limit(1);
    if (!existing) return { ok: false, message: "Alumni tidak ditemukan." };
    if (!canWriteSchool(current, existing.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    await db.delete(schema.alumni).where(eq(schema.alumni.id, id));

    await recordAudit({
      userId: current.id,
      schoolId: existing.schoolId,
      action: "DELETE_ALUMNI",
      entity: "alumni",
      entityId: id,
    });

    revalidatePath("/master/alumni");
    return { ok: true, message: "Data alumni dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
