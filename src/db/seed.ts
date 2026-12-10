import "dotenv/config";
import bcrypt from "bcryptjs";
import { and, count, eq } from "drizzle-orm";
import { db, schema } from "./index";
import { todayIsoDate } from "@/lib/phase1-constants";
import type { Role } from "@/lib/roles";

async function seed() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PROD_SEED !== "true"
  ) {
    throw new Error(
      "Refusing to run db:seed in production. Set ALLOW_PROD_SEED=true explicitly if intended.",
    );
  }
  console.log("Seeding Smart Cendekia (Phase 0 - Phase 7, idempotent)...");

  // 1. Foundation (never overwrite existing admin-edited branding on re-seed — DEF-034)
  const foundationDefaults = {
    name: "Yayasan Pendidikan Smart Cendekia",
    shortName: "Smart Cendekia",
    systemName: "Sistem Manajemen Sekolah",
    tagline:
      "Pengelolaan akademik, kehadiran, dan administrasi keuangan untuk seluruh jenjang SD, SMP, dan SMA di bawah satu yayasan.",
    heroTitle: "Kelola seluruh unit sekolah yayasan dalam satu portal.",
    heroSubtitle:
      "Pantau kegiatan belajar, kehadiran gerbang RFID, pembayaran SPP, hingga laporan keuangan SD, SMP, dan SMA secara rapi dan transparan.",
    versionTag: "TA 2026/2027",
    address: "Jl. Pendidikan Terpadu No. 1, Jakarta Selatan",
    phone: "0851-7974-3232",
    email: "sekretariat@smartcendekia.sch.id",
    chairmanName: "Dr. H. Ahmad Fauzi, M.Pd.",
  };

  let [foundation] = await db.select().from(schema.foundations).limit(1);
  if (!foundation) {
    [foundation] = await db
      .insert(schema.foundations)
      .values(foundationDefaults)
      .returning();
    console.log("Created foundation:", foundation.name);
  }

  // 2. Schools (match stably by NPSN first, fallback to name — DEF-034)
  const defaultSchools: Array<{
    name: string;
    level: (typeof schema.SCHOOL_LEVELS)[number];
    npsn: string;
    openTime: string;
    closeTime: string;
    address: string;
  }> = [
    {
      name: "SD NEGERI 1",
      level: "SD",
      npsn: "20100001",
      openTime: "07:00",
      closeTime: "14:00",
      address: "Komplek Pendidikan Blok A, Jakarta",
    },
    {
      name: "SMP NEGERI 1",
      level: "SMP",
      npsn: "20100002",
      openTime: "07:00",
      closeTime: "14:00",
      address: "Komplek Pendidikan Blok B, Jakarta",
    },
    {
      name: "SMA NEGERI 1",
      level: "SMA",
      npsn: "20100003",
      openTime: "07:00",
      closeTime: "14:00",
      address: "Komplek Pendidikan Blok C, Jakarta",
    },
  ];

  const existingSchools = await db.select().from(schema.schools);
  const schoolByNpsn = new Map(
    existingSchools.filter((s) => s.npsn).map((s) => [s.npsn!, s]),
  );
  const schoolByName = new Map(existingSchools.map((s) => [s.name, s]));

  for (const s of defaultSchools) {
    const found = schoolByNpsn.get(s.npsn) ?? schoolByName.get(s.name);
    if (!found) {
      const [inserted] = await db
        .insert(schema.schools)
        .values({
          foundationId: foundation.id,
          name: s.name,
          level: s.level,
          npsn: s.npsn,
          openTime: s.openTime,
          closeTime: s.closeTime,
          address: s.address,
        })
        .returning();
      schoolByNpsn.set(s.npsn, inserted);
      schoolByName.set(inserted.name, inserted);
      console.log("Created school:", inserted.name);
    } else {
      schoolByNpsn.set(s.npsn, found);
    }
  }

  const sd = schoolByNpsn.get("20100001")!;
  const smp = schoolByNpsn.get("20100002")!;
  const sma = schoolByNpsn.get("20100003")!;

  // 3. Users
  const passwordHash = await bcrypt.hash("password123", 10);

  const seedUsers: Array<{
    name: string;
    username: string;
    email: string;
    role: Role;
    schoolId: number | null;
    rfid?: string;
    phone?: string;
  }> = [
    {
      name: "Super Administrator",
      username: "admin",
      email: "admin@eduroomapp.com",
      role: "SUPER_ADMIN",
      schoolId: null,
      phone: "08110000001",
    },
    {
      name: "Admin Yayasan Cendekia",
      username: "yayasan",
      email: "yayasan@eduroomapp.com",
      role: "ADMIN_YAYASAN",
      schoolId: null,
      phone: "08110000002",
    },
    {
      name: "Dr. H. Ahmad Fauzi",
      username: "ketua",
      email: "ketua@eduroomapp.com",
      role: "KETUA_YAYASAN",
      schoolId: null,
      phone: "08110000003",
    },
    {
      name: "Dra. Siti Aminah, M.Pd.",
      username: "kepsek_sma",
      email: "kepsek.sma@eduroomapp.com",
      role: "KEPALA_SEKOLAH",
      schoolId: sma.id,
      rfid: "1000001001",
      phone: "08120000001",
    },
    {
      name: "Rizky Pratama",
      username: "admin_sd",
      email: "admin.sd@eduroomapp.com",
      role: "ADMIN_LEMBAGA",
      schoolId: sd.id,
      rfid: "1000001002",
      phone: "08120000002",
    },
    {
      name: "Dewi Kartika, S.E.",
      username: "bendahara",
      email: "bendahara.sma@eduroomapp.com",
      role: "BENDAHARA_LEMBAGA",
      schoolId: sma.id,
      rfid: "1000001003",
      phone: "08120000003",
    },
    {
      name: "Budi Santoso, S.Pd.",
      username: "guru",
      email: "budi.guru@eduroomapp.com",
      role: "GURU",
      schoolId: sma.id,
      rfid: "2000002001",
      phone: "08130000001",
    },
    {
      name: "Rina Marlina, M.Pd.",
      username: "guru_rina",
      email: "rina.guru@eduroomapp.com",
      role: "WALI_KELAS",
      schoolId: sma.id,
      rfid: "2000002002",
      phone: "08130000002",
    },
    {
      name: "Ali Akbar",
      username: "siswa",
      email: "ali.siswa@eduroomapp.com",
      role: "SISWA",
      schoolId: sma.id,
      rfid: "3000003001",
      phone: "08140000001",
    },
    {
      name: "Siti Rahma",
      username: "siswa_siti",
      email: "siti.siswa@eduroomapp.com",
      role: "SISWA",
      schoolId: sma.id,
      rfid: "3000003002",
      phone: "08140000002",
    },
    {
      name: "Bagas Pratama",
      username: "siswa_bagas",
      email: "bagas.siswa@eduroomapp.com",
      role: "SISWA",
      schoolId: smp.id,
      rfid: "3000003003",
      phone: "08140000003",
    },
    {
      name: "Naila Azkia",
      username: "siswa_naila",
      email: "naila.siswa@eduroomapp.com",
      role: "SISWA",
      schoolId: sd.id,
      rfid: "3000003004",
      phone: "08140000004",
    },
    {
      name: "Hendra Wijaya (Wali Ali)",
      username: "orangtua",
      email: "hendra.wali@eduroomapp.com",
      role: "ORANG_TUA",
      schoolId: sma.id,
      phone: "08150000001",
    },
    {
      name: "Nadia Putri (Calon SMP)",
      username: "calonsiswa",
      email: "nadia.ppdb@eduroomapp.com",
      role: "CALON_SISWA",
      schoolId: smp.id,
      phone: "08160000001",
    },
    // Complete remaining 9 RBAC roles so all 20 roles have verifiable test accounts (DEF-034)
    {
      name: "Ir. Hendro Wibowo, M.M.",
      username: "direktur",
      email: "direktur@eduroomapp.com",
      role: "DIREKTUR",
      schoolId: null,
      phone: "08110000004",
    },
    {
      name: "Hj. Ratna Sari, S.E., Ak.",
      username: "bendahara_yayasan",
      email: "bendahara.yayasan@eduroomapp.com",
      role: "BENDAHARA_YAYASAN",
      schoolId: null,
      phone: "08110000005",
    },
    {
      name: "Agus Salim, S.Kom.",
      username: "tu_sma",
      email: "tu.sma@eduroomapp.com",
      role: "TATA_USAHA",
      schoolId: sma.id,
      rfid: "1000001004",
      phone: "08120000004",
    },
    {
      name: "Dedi Kurniawan",
      username: "sarpras_sma",
      email: "sarpras.sma@eduroomapp.com",
      role: "SARPRAS",
      schoolId: sma.id,
      rfid: "1000001005",
      phone: "08120000005",
    },
    {
      name: "Slamet Riyadi",
      username: "satpam_sma",
      email: "satpam.sma@eduroomapp.com",
      role: "SATPAM",
      schoolId: sma.id,
      rfid: "1000001006",
      phone: "08120000006",
    },
    {
      name: "Ust. H. Lukman Hakim",
      username: "admin_pesantren",
      email: "pesantren.sma@eduroomapp.com",
      role: "ADMIN_PESANTREN",
      schoolId: sma.id,
      rfid: "1000001007",
      phone: "08120000007",
    },
    {
      name: "Ust. Muhammad Iqbal, Lc.",
      username: "ustadz_sma",
      email: "ustadz.sma@eduroomapp.com",
      role: "USTADZ",
      schoolId: sma.id,
      rfid: "2000002003",
      phone: "08130000003",
    },
    {
      name: "Lestari Wulandari, S.Psi.",
      username: "bk_sma",
      email: "bk.sma@eduroomapp.com",
      role: "BK",
      schoolId: sma.id,
      rfid: "1000001008",
      phone: "08120000008",
    },
    {
      name: "Fajar Nugroho, S.I.P.",
      username: "pustakawan_sma",
      email: "pustakawan.sma@eduroomapp.com",
      role: "PUSTAKAWAN",
      schoolId: sma.id,
      rfid: "1000001009",
      phone: "08120000009",
    },
  ];

  const userByUsername = new Map<string, number>();

  for (const u of seedUsers) {
    const [existing] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.username, u.username))
      .limit(1);

    if (existing) {
      userByUsername.set(u.username, existing.id);
    } else {
      const [created] = await db
        .insert(schema.users)
        .values({
          name: u.name,
          username: u.username,
          email: u.email,
          passwordHash,
          role: u.role,
          schoolId: u.schoolId,
          rfid: u.rfid ?? null,
          phone: u.phone ?? null,
          isActive: true,
        })
        .returning({ id: schema.users.id });
      userByUsername.set(u.username, created.id);
      console.log(`Created user: ${u.username} (${u.role})`);
    }
  }

  // ==================== PHASE 1 SEEDING (IDEMPOTENT) ====================

  // 4. Academic Years (1 active per school)
  const [{ totalAy }] = await db
    .select({ totalAy: count() })
    .from(schema.academicYears);
  if (totalAy === 0) {
    for (const s of [sd, smp, sma]) {
      await db.insert(schema.academicYears).values({
        schoolId: s.id,
        name: "2026/2027",
        semester: "GANJIL",
        isActive: true,
      });
    }
    console.log("Seeded active academic years.");
  }

  const [smaAy] = await db
    .select()
    .from(schema.academicYears)
    .where(and(eq(schema.academicYears.schoolId, sma.id), eq(schema.academicYears.isActive, true)))
    .limit(1);

  // 5. Rooms
  const [{ totalRooms }] = await db.select({ totalRooms: count() }).from(schema.rooms);
  if (totalRooms === 0) {
    await db.insert(schema.rooms).values([
      { schoolId: sma.id, name: "Ruang X-IPA-1", code: "R-SMA-101", capacity: 36, description: "Gedung C Lt. 1, Proyektor & AC" },
      { schoolId: sma.id, name: "Lab Komputer Terpadu", code: "LAB-SMA-01", capacity: 40, description: "40 Unit PC CBT" },
      { schoolId: smp.id, name: "Ruang VII-A", code: "R-SMP-101", capacity: 34, description: "Gedung B Lt. 1" },
      { schoolId: sd.id, name: "Ruang I-A", code: "R-SD-101", capacity: 28, description: "Gedung A Lt. 1" },
    ]);
    console.log("Seeded rooms.");
  }

  const allRooms = await db.select().from(schema.rooms);
  const smaRoom = allRooms.find((r) => r.schoolId === sma.id && r.code === "R-SMA-101");
  const smpRoom = allRooms.find((r) => r.schoolId === smp.id);
  const sdRoom = allRooms.find((r) => r.schoolId === sd.id);

  // 6. Classrooms
  const [{ totalClass }] = await db
    .select({ totalClass: count() })
    .from(schema.classrooms);
  if (totalClass === 0) {
    await db.insert(schema.classrooms).values([
      {
        schoolId: sma.id,
        name: "X-IPA-1",
        gradeLevel: "10",
        homeroomTeacherId: userByUsername.get("guru_rina") ?? null,
        roomId: smaRoom?.id ?? null,
      },
      {
        schoolId: sma.id,
        name: "XI-IPA-1",
        gradeLevel: "11",
        homeroomTeacherId: userByUsername.get("guru") ?? null,
        roomId: null,
      },
      {
        schoolId: smp.id,
        name: "7-A",
        gradeLevel: "7",
        homeroomTeacherId: null,
        roomId: smpRoom?.id ?? null,
      },
      {
        schoolId: sd.id,
        name: "1-A",
        gradeLevel: "1",
        homeroomTeacherId: null,
        roomId: sdRoom?.id ?? null,
      },
    ]);
    console.log("Seeded classrooms.");
  }

  const allClasses = await db.select().from(schema.classrooms);
  const smaClass = allClasses.find((c) => c.schoolId === sma.id && c.name === "X-IPA-1");
  const smpClass = allClasses.find((c) => c.schoolId === smp.id);
  const sdClass = allClasses.find((c) => c.schoolId === sd.id);

  // 7. Subjects
  const [{ totalSub }] = await db.select({ totalSub: count() }).from(schema.subjects);
  if (totalSub === 0) {
    await db.insert(schema.subjects).values([
      { schoolId: sma.id, code: "MTK-W", name: "Matematika Wajib", groupName: "Umum" },
      { schoolId: sma.id, code: "BIN", name: "Bahasa Indonesia", groupName: "Umum" },
      { schoolId: sma.id, code: "FIS", name: "Fisika", groupName: "Peminatan" },
      { schoolId: sma.id, code: "PAI", name: "Pendidikan Agama Islam", groupName: "Kepesantrenan" },
      { schoolId: smp.id, code: "MTK-7", name: "Matematika", groupName: "Umum" },
      { schoolId: sd.id, code: "TEM-1", name: "Tematik Terpadu", groupName: "Umum" },
    ]);
    console.log("Seeded subjects.");
  }

  // 8. TimeSlots (SMA NEGERI 1, Senin & Selasa)
  const [{ totalSlots }] = await db
    .select({ totalSlots: count() })
    .from(schema.timeSlots);
  if (totalSlots === 0) {
    const slotDefs = [
      { slotNumber: 1, startTime: "07:00", endTime: "07:45", isBreak: false },
      { slotNumber: 2, startTime: "07:45", endTime: "08:30", isBreak: false },
      { slotNumber: 3, startTime: "08:30", endTime: "09:15", isBreak: false },
      { slotNumber: 4, startTime: "09:15", endTime: "09:35", isBreak: true },
      { slotNumber: 5, startTime: "09:35", endTime: "10:20", isBreak: false },
      { slotNumber: 6, startTime: "10:20", endTime: "11:05", isBreak: false },
    ];
    for (const day of [1, 2, 3, 4, 5]) {
      for (const s of slotDefs) {
        await db.insert(schema.timeSlots).values({
          schoolId: sma.id,
          dayOfWeek: day,
          slotNumber: s.slotNumber,
          startTime: s.startTime,
          endTime: s.endTime,
          isBreak: s.isBreak,
        });
      }
    }
    console.log("Seeded time slots for SMA NEGERI 1.");
  }

  // 9. Teaching Assignments
  const [{ totalTa }] = await db
    .select({ totalTa: count() })
    .from(schema.teachingAssignments);
  if (totalTa === 0 && smaAy && smaClass) {
    const smaSubjects = await db
      .select()
      .from(schema.subjects)
      .where(eq(schema.subjects.schoolId, sma.id));
    const mtk = smaSubjects.find((s) => s.code === "MTK-W");
    const bin = smaSubjects.find((s) => s.code === "BIN");
    const guruId = userByUsername.get("guru");
    const rinaId = userByUsername.get("guru_rina");

    if (mtk && guruId) {
      await db.insert(schema.teachingAssignments).values({
        schoolId: sma.id,
        academicYearId: smaAy.id,
        teacherId: guruId,
        subjectId: mtk.id,
        classroomId: smaClass.id,
        weeklyHours: 4,
      });
    }
    if (bin && rinaId) {
      await db.insert(schema.teachingAssignments).values({
        schoolId: sma.id,
        academicYearId: smaAy.id,
        teacherId: rinaId,
        subjectId: bin.id,
        classroomId: smaClass.id,
        weeklyHours: 4,
      });
    }
    console.log("Seeded teaching assignments.");
  }

  // 10. Student Profiles
  const [{ totalStudents }] = await db
    .select({ totalStudents: count() })
    .from(schema.studentProfiles);
  if (totalStudents === 0) {
    const sAli = userByUsername.get("siswa");
    const sSiti = userByUsername.get("siswa_siti");
    const sBagas = userByUsername.get("siswa_bagas");
    const sNaila = userByUsername.get("siswa_naila");

    if (sAli && smaClass) {
      await db.insert(schema.studentProfiles).values({
        userId: sAli,
        schoolId: sma.id,
        classroomId: smaClass.id,
        nis: "20261001",
        nisn: "0081234501",
        gender: "L",
        birthPlace: "Jakarta",
        birthDate: "2010-04-12",
        religion: "Islam",
        address: "Jl. Kemang Raya No. 12",
        guardianName: "Hendra Wijaya",
        guardianWhatsapp: "08150000001",
        status: "AKTIF",
        hasDocKk: true,
        hasDocIjazah: true,
      });
    }
    if (sSiti && smaClass) {
      await db.insert(schema.studentProfiles).values({
        userId: sSiti,
        schoolId: sma.id,
        classroomId: smaClass.id,
        nis: "20261002",
        nisn: "0081234502",
        gender: "P",
        birthPlace: "Bandung",
        birthDate: "2010-08-21",
        religion: "Islam",
        address: "Jl. Tebet Barat No. 4",
        guardianName: "Rahmat Hidayat",
        guardianWhatsapp: "08150000002",
        status: "AKTIF",
        hasDocKk: true,
      });
    }
    if (sBagas && smpClass) {
      await db.insert(schema.studentProfiles).values({
        userId: sBagas,
        schoolId: smp.id,
        classroomId: smpClass.id,
        nis: "20260701",
        nisn: "0111234501",
        gender: "L",
        birthPlace: "Bekasi",
        birthDate: "2013-02-14",
        religion: "Islam",
        address: "Jl. Kalimalang No. 8",
        guardianName: "Susilo Pratama",
        guardianWhatsapp: "08150000003",
        status: "AKTIF",
        hasDocKk: true,
      });
    }
    if (sNaila && sdClass) {
      await db.insert(schema.studentProfiles).values({
        userId: sNaila,
        schoolId: sd.id,
        classroomId: sdClass.id,
        nis: "20260101",
        nisn: "0181234501",
        gender: "P",
        birthPlace: "Jakarta",
        birthDate: "2019-06-05",
        religion: "Islam",
        address: "Jl. Cilandak Tengah No. 2",
        guardianName: "Fajar Azkia",
        guardianWhatsapp: "08150000004",
        status: "AKTIF",
        hasDocKk: true,
      });
    }
    console.log("Seeded student profiles.");
  }

  // 11. Staff Profiles
  const [{ totalStaff }] = await db
    .select({ totalStaff: count() })
    .from(schema.staffProfiles);
  if (totalStaff === 0) {
    const gBudi = userByUsername.get("guru");
    const gRina = userByUsername.get("guru_rina");
    if (gBudi) {
      await db.insert(schema.staffProfiles).values({
        userId: gBudi,
        schoolId: sma.id,
        backTitle: "S.Pd.",
        nip: "198805122015031002",
        nuptk: "8844766667110012",
        gender: "L",
        education: "S1 Pendidikan Matematika",
        employmentStatus: "GTY",
        positionTitle: "Guru Mata Pelajaran",
        joinDate: "2019-07-15",
      });
    }
    if (gRina) {
      await db.insert(schema.staffProfiles).values({
        userId: gRina,
        schoolId: sma.id,
        backTitle: "M.Pd.",
        nip: "199002182018012004",
        gender: "P",
        education: "S2 Pendidikan Bahasa",
        employmentStatus: "GTY",
        positionTitle: "Wali Kelas",
        joinDate: "2020-07-01",
      });
    }
    console.log("Seeded staff profiles.");
  }

  // 12. Alumni
  const [{ totalAlumni }] = await db.select({ totalAlumni: count() }).from(schema.alumni);
  if (totalAlumni === 0) {
    await db.insert(schema.alumni).values([
      {
        schoolId: sma.id,
        fullName: "Muhammad Rizki Ramadhan",
        nisn: "0051239901",
        gender: "L",
        phone: "08129998881",
        graduationYear: 2025,
        status: "KULIAH",
        institutionName: "Universitas Indonesia",
        roleOrMajor: "Teknik Informatika",
      },
      {
        schoolId: sma.id,
        fullName: "Aisyah Nurhaliza",
        nisn: "0051239902",
        gender: "P",
        phone: "08129998882",
        graduationYear: 2025,
        status: "BEKERJA",
        institutionName: "PT Telkom Indonesia",
        roleOrMajor: "Product Operations",
      },
    ]);
    console.log("Seeded alumni.");
  }

  // 13. Holidays
  const [{ totalHolidays }] = await db.select({ totalHolidays: count() }).from(schema.holidays);
  if (totalHolidays === 0) {
    await db.insert(schema.holidays).values({
      schoolId: null,
      title: "Hari Guru Nasional & Peringatan PGRI",
      startDate: "2026-11-25",
      endDate: "2026-11-25",
      isNational: true,
      notes: "Upacara bendera & kegiatan apresiasi pendidik",
    });
  }

  // 14. Guest log sample
  const [{ totalGuests }] = await db.select({ totalGuests: count() }).from(schema.guestLogs);
  if (totalGuests === 0) {
    await db.insert(schema.guestLogs).values({
      schoolId: sma.id,
      visitorName: "Drs. Ridwan Kamiluddin",
      institution: "Pengawas Dinas Pendidikan",
      phone: "08112233445",
      purpose: "Visitasi Kurikulum & Akreditasi Semester Ganjil",
      hostPerson: "Dra. Siti Aminah, M.Pd.",
      qrCode: "PASS-SMA-20261118-01",
      status: "INSIDE",
    });
  }

  // 15. Today attendance sample
  const today = todayIsoDate();
  const [{ totalAtt }] = await db.select({ totalAtt: count() }).from(schema.attendances);
  if (totalAtt === 0) {
    const sAli = userByUsername.get("siswa");
    const gBudi = userByUsername.get("guru");
    if (sAli) {
      await db.insert(schema.attendances).values({
        schoolId: sma.id,
        userId: sAli,
        date: today,
        checkInTime: new Date(),
        status: "HADIR",
        source: "KIOSK_RFID",
      });
    }
    if (gBudi) {
      await db.insert(schema.attendances).values({
        schoolId: sma.id,
        userId: gBudi,
        date: today,
        checkInTime: new Date(),
        status: "HADIR",
        source: "KIOSK_RFID",
      });
    }
  }

  console.log("Phase 0 + Phase 1 seed complete.");

  // ==================== PHASE 2 SEEDING (IDEMPOTENT) ====================

  // 16. Fee Categories (Pos Biaya)
  const [{ totalFee }] = await db.select({ totalFee: count() }).from(schema.feeCategories);
  if (totalFee === 0) {
    await db.insert(schema.feeCategories).values([
      { schoolId: sma.id, name: "SPP Bulanan SMA", defaultAmount: 450000, coaCode: "4-101", billingType: "BULANAN" },
      { schoolId: sma.id, name: "Uang Gedung SMA", defaultAmount: 2500000, coaCode: "4-102", billingType: "BEBAS" },
      { schoolId: sma.id, name: "Seragam & Atribut", defaultAmount: 850000, coaCode: "4-103", billingType: "BEBAS" },
      { schoolId: smp.id, name: "SPP Bulanan SMP", defaultAmount: 350000, coaCode: "4-101", billingType: "BULANAN" },
      { schoolId: sd.id, name: "SPP Bulanan SD", defaultAmount: 250000, coaCode: "4-101", billingType: "BULANAN" },
    ]);
    console.log("Seeded fee categories.");
  }

  // 17. Tarif Categories & Smart Matrix (SMA)
  const [{ totalTc }] = await db.select({ totalTc: count() }).from(schema.tarifCategories);
  if (totalTc === 0) {
    const [reg, anakGuru, beasiswa] = await db
      .insert(schema.tarifCategories)
      .values([
        { schoolId: sma.id, name: "Reguler", description: "Tarif standar siswa reguler" },
        { schoolId: sma.id, name: "Anak Guru / Karyawan", description: "Diskon 50% khusus putra/putri PTK" },
        { schoolId: sma.id, name: "Beasiswa Prestasi", description: "Pembebasan SPP 100%" },
      ])
      .returning();

    const smaFees = await db
      .select()
      .from(schema.feeCategories)
      .where(eq(schema.feeCategories.schoolId, sma.id));
    const sppSma = smaFees.find((f) => f.name.includes("SPP"));
    if (sppSma) {
      await db.insert(schema.smartTarifMatrix).values([
        { schoolId: sma.id, feeCategoryId: sppSma.id, tarifCategoryId: reg.id, amount: 450000 },
        { schoolId: sma.id, feeCategoryId: sppSma.id, tarifCategoryId: anakGuru.id, amount: 225000 },
        { schoolId: sma.id, feeCategoryId: sppSma.id, tarifCategoryId: beasiswa.id, amount: 0 },
      ]);
    }
    console.log("Seeded smart tarif categories & matrix.");
  }

  // 18. Student Bills, Payment Transaction, Online Verification & Savings
  const [{ totalBills }] = await db.select({ totalBills: count() }).from(schema.studentBills);
  if (totalBills === 0) {
    const allSp = await db.select().from(schema.studentProfiles);
    const allFees = await db.select().from(schema.feeCategories);
    const sppSma = allFees.find((f) => f.schoolId === sma.id && f.billingType === "BULANAN");
    const gedungSma = allFees.find((f) => f.schoolId === sma.id && f.name.includes("Gedung"));
    const sppSmp = allFees.find((f) => f.schoolId === smp.id && f.billingType === "BULANAN");
    const sppSd = allFees.find((f) => f.schoolId === sd.id && f.billingType === "BULANAN");

    const aliSp = allSp.find((s) => s.nis === "20261001");
    const sitiSp = allSp.find((s) => s.nis === "20261002");
    const bagasSp = allSp.find((s) => s.nis === "20260701");
    const nailaSp = allSp.find((s) => s.nis === "20260101");

    const bendaharaId = userByUsername.get("bendahara") ?? userByUsername.get("admin")!;

    if (aliSp && sppSma) {
      const [aliBill] = await db
        .insert(schema.studentBills)
        .values({
          schoolId: sma.id,
          studentProfileId: aliSp.id,
          feeCategoryId: sppSma.id,
          periodLabel: "2026-11",
          title: "SPP Bulanan SMA - Nov 2026",
          amount: 450000,
          paidAmount: 0,
          dueDate: "2026-11-20",
          status: "BELUM_LUNAS",
        })
        .returning();

      if (gedungSma) {
        await db.insert(schema.studentBills).values({
          schoolId: sma.id,
          studentProfileId: aliSp.id,
          feeCategoryId: gedungSma.id,
          periodLabel: "2026",
          title: "Uang Gedung SMA",
          amount: 2500000,
          paidAmount: 1000000,
          dueDate: "2026-12-15",
          status: "CICILAN",
        });
      }

      // 1 Pending Online Verification
      await db.insert(schema.onlinePaymentVerifications).values({
        schoolId: sma.id,
        billId: aliBill.id,
        studentProfileId: aliSp.id,
        transferAmount: 450000,
        bankName: "Bank Syariah Indonesia (BSI)",
        senderName: "Hendra Wijaya",
        proofRef: "TRF-BSI-20261118-8891",
        status: "PENDING",
      });

      // Savings balance + tx for Ali
      await db
        .update(schema.studentProfiles)
        .set({ savingsBalance: 350000 })
        .where(eq(schema.studentProfiles.id, aliSp.id));
      await db.insert(schema.savingsTransactions).values({
        schoolId: sma.id,
        studentProfileId: aliSp.id,
        type: "SETOR",
        amount: 350000,
        balanceAfter: 350000,
        notes: "Setoran awal tabungan santri",
        operatorId: bendaharaId,
      });
    }

    if (sitiSp && sppSma) {
      const [sitiBill] = await db
        .insert(schema.studentBills)
        .values({
          schoolId: sma.id,
          studentProfileId: sitiSp.id,
          feeCategoryId: sppSma.id,
          periodLabel: "2026-11",
          title: "SPP Bulanan SMA - Nov 2026",
          amount: 450000,
          paidAmount: 450000,
          dueDate: "2026-11-20",
          status: "LUNAS",
        })
        .returning();

      await db.insert(schema.paymentTransactions).values({
        schoolId: sma.id,
        billId: sitiBill.id,
        studentProfileId: sitiSp.id,
        receiptNo: "KW-20261118-0001",
        amountPaid: 450000,
        method: "TUNAI",
        cashierId: bendaharaId,
        notes: "Pembayaran SPP November lunas",
      });

      await db
        .update(schema.studentProfiles)
        .set({ savingsBalance: 200000 })
        .where(eq(schema.studentProfiles.id, sitiSp.id));
      await db.insert(schema.savingsTransactions).values({
        schoolId: sma.id,
        studentProfileId: sitiSp.id,
        type: "SETOR",
        amount: 200000,
        balanceAfter: 200000,
        notes: "Setoran tabungan",
        operatorId: bendaharaId,
      });
    }

    if (bagasSp && sppSmp) {
      await db.insert(schema.studentBills).values({
        schoolId: smp.id,
        studentProfileId: bagasSp.id,
        feeCategoryId: sppSmp.id,
        periodLabel: "2026-11",
        title: "SPP Bulanan SMP - Nov 2026",
        amount: 350000,
        paidAmount: 0,
        dueDate: "2026-11-20",
        status: "BELUM_LUNAS",
      });
    }

    if (nailaSp && sppSd) {
      await db.insert(schema.studentBills).values({
        schoolId: sd.id,
        studentProfileId: nailaSp.id,
        feeCategoryId: sppSd.id,
        periodLabel: "2026-11",
        title: "SPP Bulanan SD - Nov 2026",
        amount: 250000,
        paidAmount: 0,
        dueDate: "2026-11-20",
        status: "BELUM_LUNAS",
      });
    }
    console.log("Seeded student bills, payments, verifications & savings.");
  }

  // 19. Default WA Gateway Config & Initial Log
  const [{ totalWa }] = await db.select({ totalWa: count() }).from(schema.waGatewayConfigs);
  if (totalWa === 0) {
    await db.insert(schema.waGatewayConfigs).values({
      foundationId: foundation.id,
      providerName: "Fonnte",
      apiUrl: "https://api.fonnte.com/send",
      apiToken: "demo-sandbox-token",
      isConnected: true,
    });
    console.log("Seeded WA Gateway configuration.");
  }

  const [{ totalWaLogs }] = await db.select({ totalWaLogs: count() }).from(schema.waBroadcastLogs);
  if (totalWaLogs === 0) {
    const adminId = userByUsername.get("admin") ?? null;
    await db.insert(schema.waBroadcastLogs).values([
      {
        schoolId: sma.id,
        targetAudience: "ARREARS_ONLY",
        recipientPhone: "08190000001",
        recipientName: "Hendra Wijaya",
        message: "Pengingat SPP Bulanan SMA periode 2026-11 atas nama Ali Akbar sebesar Rp 450.000.",
        status: "SENT",
        providerResponse: "Sandbox OK -> 08190000001 (Fonnte)",
        sentBy: adminId,
      },
      {
        schoolId: sma.id,
        targetAudience: "ALL_PARENTS",
        recipientPhone: "08190000002",
        recipientName: "Ibu Aminah",
        message: "Informasi jadwal Penilaian Akhir Semester SMA NEGERI 1 dimulai 02 Desember 2026.",
        status: "SENT",
        providerResponse: "Sandbox OK -> 08190000002 (Fonnte)",
        sentBy: adminId,
      },
    ]);
    console.log("Seeded initial WA broadcast logs.");
  }

  // 20. Chart of Accounts (Master CoA Standar Yayasan — insert-only, never overwrite admin edits)
  const defaultCoas: Array<{
    code: string;
    name: string;
    accountType: (typeof schema.COA_ACCOUNT_TYPES)[number];
    normalBalance: "DEBIT" | "KREDIT";
    reportGroup: "NERACA" | "LABA_RUGI";
    openingBalance: number;
  }> = [
    { code: "1-101", name: "Kas Tunai Bendahara Yayasan", accountType: "ASET", normalBalance: "DEBIT", reportGroup: "NERACA", openingBalance: 15000000 },
    { code: "1-102", name: "Bank Syariah Indonesia (Operasional)", accountType: "ASET", normalBalance: "DEBIT", reportGroup: "NERACA", openingBalance: 45000000 },
    { code: "2-101", name: "Dana Titipan Tabungan Santri & Siswa", accountType: "KEWAJIBAN", normalBalance: "KREDIT", reportGroup: "NERACA", openingBalance: 0 },
    { code: "3-101", name: "Aset Neto / Saldo Awal Yayasan", accountType: "MODAL", normalBalance: "KREDIT", reportGroup: "NERACA", openingBalance: 60000000 },
    { code: "4-101", name: "Pendapatan SPP & Pendidikan", accountType: "PENDAPATAN", normalBalance: "KREDIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "4-102", name: "Pendapatan Uang Gedung / DSP", accountType: "PENDAPATAN", normalBalance: "KREDIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "4-103", name: "Pendapatan Seragam & Buku", accountType: "PENDAPATAN", normalBalance: "KREDIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "4-104", name: "Pendapatan Kegiatan & Ujian", accountType: "PENDAPATAN", normalBalance: "KREDIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "4-105", name: "Pendapatan Catering & Asrama", accountType: "PENDAPATAN", normalBalance: "KREDIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "4-106", name: "Pendapatan Bagi Hasil Kantin", accountType: "PENDAPATAN", normalBalance: "KREDIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "5-101", name: "Beban Gaji, Tunjangan & Honor KBM PTK", accountType: "BEBAN", normalBalance: "DEBIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
    { code: "5-102", name: "Beban Operasional & Utilitas", accountType: "BEBAN", normalBalance: "DEBIT", reportGroup: "LABA_RUGI", openingBalance: 0 },
  ];
  const existingCoaRows = await db.select().from(schema.chartOfAccounts);
  const existingCoaCodes = new Set(existingCoaRows.map((c) => c.code));
  const missingCoas = defaultCoas.filter((c) => !existingCoaCodes.has(c.code));
  if (missingCoas.length > 0) {
    await db.insert(schema.chartOfAccounts).values(
      missingCoas.map((c) => ({
        foundationId: foundation.id,
        schoolId: null,
        code: c.code,
        name: c.name,
        accountType: c.accountType,
        normalBalance: c.normalBalance,
        reportGroup: c.reportGroup,
        openingBalance: c.openingBalance,
        level: 2,
      })),
    );
    console.log(`Seeded ${missingCoas.length} Chart of Accounts.`);
  }

  // 21. Public CMS Profile Pages (/profil/[slug])
  const [{ totalCms }] = await db.select({ totalCms: count() }).from(schema.cmsPages);
  if (totalCms === 0) {
    await db.insert(schema.cmsPages).values([
      {
        foundationId: foundation.id,
        slug: "sejarah",
        eyebrow: "PROFIL YAYASAN",
        title: "Sejarah Singkat Yayasan",
        subtitle: "Perjalanan membangun ekosistem pendidikan terintegrasi SD, SMP, dan SMA.",
        body: "Yayasan Pendidikan Smart Cendekia didirikan untuk menghadirkan layanan pendidikan berjenjang yang mengintegrasikan kurikulum nasional, teknologi digital, dan pembinaan karakter.",
        sortOrder: 1,
      },
      {
        foundationId: foundation.id,
        slug: "visi-misi",
        eyebrow: "PROFIL YAYASAN",
        title: "Visi & Misi Lembaga",
        subtitle: "Mencetak generasi cendekia, berakhlak mulia, dan adaptif terhadap teknologi.",
        body: "Visi kami adalah menjadi lembaga pendidikan unggul berbasis manajemen modern dan transparan. Misi kami mencakup penguatan literasi digital, pembinaan karakter berkelanjutan, serta keterbukaan informasi bagi orang tua.",
        sortOrder: 2,
      },
      {
        foundationId: foundation.id,
        slug: "fasilitas",
        eyebrow: "PROFIL YAYASAN",
        title: "Fasilitas Pendidikan",
        subtitle: "Sarana belajar modern untuk mendukung kegiatan belajar mengajar.",
        body: "Setiap unit dilengkapi ruang kelas multimedia, laboratorium komputer untuk CBT, perpustakaan fisik & digital, kantin cashless berbasis kartu RFID, serta sistem keamanan gerbang QR.",
        sortOrder: 3,
      },
      {
        foundationId: foundation.id,
        slug: "sambutan",
        eyebrow: "PROFIL LEMBAGA",
        title: "Sambutan Pimpinan Sekolah",
        subtitle: "Komitmen mutu layanan pendidikan bagi peserta didik dan wali murid.",
        body: "Selamat datang di portal resmi yayasan. Melalui sistem terpadu ini, orang tua dapat memantau kehadiran, perkembangan akademik, hingga administrasi keuangan secara real-time.",
        sortOrder: 4,
      },
      {
        foundationId: foundation.id,
        slug: "sambutan-ketua",
        eyebrow: "SAMBUTAN KETUA YAYASAN",
        title: "Sambutan Ketua Yayasan",
        subtitle: "Sinergi tata kelola yayasan untuk pendidikan yang akuntabel.",
        body: "Tata kelola pendidikan yang baik dimulai dari data yang akurat dan transparan. Platform ini menyatukan seluruh unit SD, SMP, dan SMA di bawah satu standar mutu bersama.",
        sortOrder: 5,
      },
    ]);
    console.log("Seeded CMS profile pages.");
  }

  // 22. Public Posts (/informasi)
  const [{ totalPosts }] = await db.select({ totalPosts: count() }).from(schema.publicPosts);
  if (totalPosts === 0) {
    await db.insert(schema.publicPosts).values([
      {
        foundationId: foundation.id,
        schoolId: null,
        category: "PENGUMUMAN",
        slug: "spmb-gelombang-awal-2026-2027",
        title: "Penerimaan Peserta Didik Baru (SPMB) Tahun Ajaran 2026/2027",
        summary: "Pendaftaran gelombang awal untuk unit SD NEGERI 1, SMP NEGERI 1, dan SMA NEGERI 1 telah dibuka melalui portal terpadu.",
        content: "Calon peserta didik dapat mendaftar melalui portal SPMB terpadu dengan melampirkan berkas KK, akta kelahiran, dan rapor semester terakhir.",
        publishedDate: "2026-11-18",
      },
      {
        foundationId: foundation.id,
        schoolId: sma.id,
        category: "AGENDA",
        slug: "ujian-cbt-terpadu-semester-ganjil-2026",
        title: "Ujian Akhir Semester Berbasis Komputer (CBT) Terpadu",
        summary: "Pelaksanaan ujian serentak menggunakan sistem CBT dengan pemantauan proctoring realtime di seluruh unit.",
        content: "Peserta ujian diharapkan memeriksa kartu peserta dan jadwal sesi ujian pada akun portal masing-masing.",
        publishedDate: "2026-12-02",
      },
      {
        foundationId: foundation.id,
        schoolId: null,
        category: "BERITA",
        slug: "implementasi-presensi-kiosk-rfid-wa",
        title: "Implementasi Presensi Kiosk RFID & Notifikasi WhatsApp Orang Tua",
        summary: "Kehadiran siswa di gerbang sekolah kini langsung mengirimkan laporan waktu tiba secara otomatis ke WhatsApp wali murid.",
        content: "Integrasi pembaca kartu RFID di gerbang masuk dengan WhatsApp Gateway membantu sekolah memastikan kedisiplinan dan keamanan siswa.",
        publishedDate: "2026-11-10",
      },
    ]);
    console.log("Seeded public posts.");
  }

  // 23. Landing Highlights & Showcase Modules (/)
  const landingSeeds: Array<{
    kind: (typeof schema.LANDING_KINDS)[number];
    keySlug: string;
    label: string;
    tag: string;
    title: string;
    description: string;
    iconKey: string;
    sortOrder: number;
  }> = [
    // 4 Pillars
    {
      kind: "PILLAR",
      keySlug: "pillar-multi-unit",
      label: "Multi-Unit Sekolah",
      tag: "YAYASAN",
      title: "Multi-Unit Sekolah",
      description:
        "Pemisahan data SD, SMP, SMA, dan Pesantren yang rapi dalam satu konsol pimpinan yayasan.",
      iconKey: "building",
      sortOrder: 1,
    },
    {
      kind: "PILLAR",
      keySlug: "pillar-rbac",
      label: "20 Peran Akses Terpisah",
      tag: "OTORISASI",
      title: "20 Peran Akses Terpisah",
      description:
        "Hak akses teratur mulai dari Ketua Yayasan, Kepala Sekolah, Bendahara, Guru, Satpam, hingga Orang Tua.",
      iconKey: "shield",
      sortOrder: 2,
    },
    {
      kind: "PILLAR",
      keySlug: "pillar-modules",
      label: "Layanan Sekolah Menyeluruh",
      tag: "LAYANAN",
      title: "Layanan Sekolah Menyeluruh",
      description:
        "Jadwal pelajaran otomatis, presensi kartu RFID, ujian komputer, rapor digital, tagihan SPP, pembukuan, dan penggajian PTK.",
      iconKey: "layers",
      sortOrder: 3,
    },
    {
      kind: "PILLAR",
      keySlug: "pillar-audit",
      label: "Riwayat Aktivitas & Keamanan",
      tag: "KEAMANAN",
      title: "Riwayat Aktivitas & Keamanan",
      description:
        "Setiap proses masuk, perubahan hak akses, dan pencatatan transaksi tersimpan lengkap beserta waktu kejadian.",
      iconKey: "lock",
      sortOrder: 4,
    },
    // 5 Showcase Modules
    {
      kind: "MODULE",
      keySlug: "kiosk",
      label: "Presensi Gerbang RFID & QR",
      tag: "PRESENSI",
      title: "Pindai kartu pelajar cepat dengan kabar otomatis ke wali murid",
      description:
        "Mendukung pembaca kartu RFID di gerbang, kode QR pos satpam, dan pencatatan harian per unit sekolah.",
      iconKey: "radio",
      sortOrder: 1,
    },
    {
      kind: "MODULE",
      keySlug: "academic",
      label: "Akademik & Jadwal Pelajaran",
      tag: "AKADEMIK",
      title: "Penyusunan jadwal bebas bentrok, rombel, dan jam mengajar guru",
      description:
        "Atur jadwal kelas lintas jenjang, pantau kegiatan belajar harian, serta kelola kalender akademik yayasan.",
      iconKey: "monitor",
      sortOrder: 2,
    },
    {
      kind: "MODULE",
      keySlug: "billing",
      label: "Tagihan SPP & Tabungan Santri",
      tag: "KEUANGAN",
      title: "Tarif SPP berjenjang, loket kasir sekolah, dan tabungan siswa",
      description:
        "Kelola pos biaya tiap unit, buat tagihan bulanan massal, verifikasi transfer wali murid, dan catat saldo tabungan.",
      iconKey: "credit-card",
      sortOrder: 3,
    },
    {
      kind: "MODULE",
      keySlug: "accounting",
      label: "Pembukuan & Akun Keuangan",
      tag: "PEMBUKUAN",
      title: "Daftar akun keuangan yayasan terhubung langsung ke pos biaya",
      description:
        "Struktur pembukuan pendidikan yang memetakan penerimaan SPP, uang gedung, seragam, hingga simpanan tabungan.",
      iconKey: "calculator",
      sortOrder: 4,
    },
    {
      kind: "MODULE",
      keySlug: "wa",
      label: "Direktori PTK & Siaran WhatsApp",
      tag: "KOMUNIKASI",
      title: "Data guru terpadu dengan pengiriman pengumuman WhatsApp",
      description:
        "Hubungkan data tenaga pendidik dan wali murid untuk mengirim pengingat SPP serta kabar kegiatan sekolah.",
      iconKey: "shield-check",
      sortOrder: 5,
    },
  ];

  const [{ totalLanding }] = await db.select({ totalLanding: count() }).from(schema.landingContents);
  if (totalLanding === 0) {
    await db.insert(schema.landingContents).values(
      landingSeeds.map((row) => ({ foundationId: foundation.id, ...row })),
    );
    console.log("Seeded landing highlights & showcase modules.");
  }

  // 24. System Phases Roadmap (/dashboard & [...slug])
  const phaseSeeds = [
    {
      phaseNumber: 0,
      title: "Fondasi, Hak Akses & Multi-Unit",
      description:
        "Pengelolaan akun dengan 20 peran terpisah, isolasi data antar-sekolah, manajemen pengguna, dan riwayat keamanan.",
      isActive: true,
    },
    {
      phaseNumber: 1,
      title: "Data Induk, Akademik & Presensi RFID",
      description:
        "Data Induk Akademik (Tahun Ajaran, Rombel, Ruangan, Mapel, Siswa, PTK), Penyusunan Jadwal Otomatis, Presensi Kiosk RFID & Monitor Gerbang Satpam.",
      isActive: true,
    },
    {
      phaseNumber: 2,
      title: "Tagihan SPP, Kasir & Siaran WhatsApp",
      description:
        "Pengelolaan Tarif SPP, Loket Kasir Pembayaran, Tabungan Santri/Siswa, serta Pengiriman Pengumuman WhatsApp Terpadu.",
      isActive: true,
    },
    {
      phaseNumber: 3,
      title: "Ujian Komputer (CBT) & E-Rapor",
      description:
        "Bank Soal, Ujian Komputer Online dengan Pengawasan Langsung, serta Rapor Digital Kurikulum Merdeka & Kepesantrenan.",
      isActive: true,
    },
    {
      phaseNumber: 4,
      title: "Pembukuan Keuangan & Kantin",
      description:
        "Pembukuan Yayasan (Daftar Akun, Jurnal, Buku Kas, Buku Besar, Neraca, Laba Rugi, Arus Kas) dan Kasir Kantin Kartu RFID.",
      isActive: true,
    },
    {
      phaseNumber: 5,
      title: "Penggajian PTK, Sarpras, BK & Persuratan",
      description:
        "Penggajian PTK, Inventaris Aset Sarpras, Bimbingan Konseling (BK), Tata Usaha Persuratan, dan Perpustakaan Digital.",
      isActive: true,
    },
    {
      phaseNumber: 6,
      title: "PPDB Online, Berita & Portal Wali",
      description:
        "Penerimaan Peserta Didik Baru (SPMB/PPDB Online), Pengumuman Publik, serta Portal Khusus Guru, Siswa, dan Orang Tua.",
      isActive: true,
    },
    {
      phaseNumber: 7,
      title: "Pengujian Akhir & Pemeliharaan",
      description:
        "Pengaturan Tema, Penyesuaian Bahasa, Pencadangan Data, dan Uji Kesiapan Operasional Penuh.",
      isActive: true,
    },
  ];

  const [{ totalPhases }] = await db.select({ totalPhases: count() }).from(schema.systemPhases);
  if (totalPhases === 0) {
    await db.insert(schema.systemPhases).values(
      phaseSeeds.map((row) => ({ foundationId: foundation.id, ...row })),
    );
    console.log("Seeded system roadmap phases.");
  }

  // 25. Master Dropdown Options (Staff Positions, WA Providers, School Levels)
  const [{ totalOpts }] = await db.select({ totalOpts: count() }).from(schema.masterOptions);
  if (totalOpts === 0) {
    const staffPositions = [
      "Guru Mata Pelajaran",
      "Wali Kelas",
      "Guru BK / Konselor",
      "Kepala Sekolah",
      "Wakil Kepala Sekolah",
      "Tata Usaha (TU)",
      "Kepala TU",
      "Bendahara Sekolah",
      "Admin / Operator Sekolah",
      "Pustakawan",
      "Sarana Prasarana (Sarpras)",
      "Satpam / Keamanan",
    ];
    const waProviders = [
      { code: "CloudWA (wa5391.cloudwa.my.id)", label: "CloudWA (wa5391.cloudwa.my.id)", url: "https://wa5391.cloudwa.my.id/api/send" },
      { code: "Akar-Dev Gateway", label: "Akar-Dev Gateway", url: "https://api.akardev.id/wa/send" },
      { code: "Fonnte", label: "Fonnte", url: "https://api.fonnte.com/send" },
      { code: "Wablas", label: "Wablas", url: "https://pati.wablas.com/api/send-message" },
      { code: "RuangWA", label: "RuangWA", url: "https://app.ruangwa.id/api/send_message" },
      { code: "Custom / Self-Hosted", label: "Custom / Self-Hosted", url: "http://localhost:8080/send" },
    ];
    const schoolLevels = ["TK", "SD", "SMP", "SMA", "SMK", "PESANTREN"];

    await db.insert(schema.masterOptions).values([
      ...staffPositions.map((pos, i) => ({
        category: "STAFF_POSITION",
        code: pos,
        label: pos,
        sortOrder: i + 1,
      })),
      ...waProviders.map((p, i) => ({
        category: "WA_PROVIDER",
        code: p.code,
        label: p.label,
        extraValue: p.url,
        sortOrder: i + 1,
      })),
      ...schoolLevels.map((lvl, i) => ({
        category: "SCHOOL_LEVEL",
        code: lvl,
        label: lvl,
        sortOrder: i + 1,
      })),
    ]);
    console.log("Seeded master reference options.");
  }

  // 26. Phase 3: CBT, E-Rapor KKM/Settings, Boarding Report & Student Guardians
  const [allSchools, allSubjects, allClassrooms, allUsers, allStudents, allAcademicYears] =
    await Promise.all([
      db.select().from(schema.schools),
      db.select().from(schema.subjects),
      db.select().from(schema.classrooms),
      db.select().from(schema.users),
      db.select().from(schema.studentProfiles),
      db.select().from(schema.academicYears),
    ]);

  const [{ totalBanks }] = await db
    .select({ totalBanks: count() })
    .from(schema.cbtQuestionBanks);
  if (totalBanks === 0 && allSchools.length > 0 && allSubjects.length > 0) {
    const teacherUser =
      allUsers.find((u) => u.role === "GURU") ??
      allUsers.find((u) => u.role === "KEPALA_SEKOLAH") ??
      allUsers[0];
    const sub1 = allSubjects[0];
    const sub2 = allSubjects[1] ?? allSubjects[0];
    const cls1 = allClassrooms.find((c) => c.schoolId === sub1.schoolId) ?? allClassrooms[0];
    const cls2 = allClassrooms.find((c) => c.schoolId === sub2.schoolId) ?? allClassrooms[0];

    const [bank1, bank2] = await db
      .insert(schema.cbtQuestionBanks)
      .values([
        {
          schoolId: sub1.schoolId,
          subjectId: sub1.id,
          teacherId: teacherUser?.id ?? null,
          code: "BANK-01-GANJIL",
          title: `Evaluasi Tengah Semester ${sub1.name}`,
          gradeLevel: cls1?.gradeLevel ?? "10",
          description: "Paket soal pilihan ganda evaluasi kompetensi dasar semester berjalan.",
          isActive: true,
        },
        {
          schoolId: sub2.schoolId,
          subjectId: sub2.id,
          teacherId: teacherUser?.id ?? null,
          code: "BANK-02-LITERASI",
          title: `Tryout Kompetensi ${sub2.name}`,
          gradeLevel: cls2?.gradeLevel ?? "7",
          description: "Latihan soal pemantapan materi dan penalaran terstruktur.",
          isActive: true,
        },
      ])
      .returning();

    const insertedQuestions = await db
      .insert(schema.cbtQuestions)
      .values([
      {
        bankId: bank1.id,
        questionType: "PG",
        prompt: "Nilai dari 3x + 5 = 20 menghasilkan nilai x sebesar?",
        optionA: "3",
        optionB: "4",
        optionC: "5",
        optionD: "6",
        correctAnswer: "C",
        weight: 25,
        sortOrder: 1,
      },
      {
        bankId: bank1.id,
        questionType: "PG",
        prompt: "Hasil penyederhanaan bentuk aljabar 2(a + 3b) - (a - 2b) adalah?",
        optionA: "a + 8b",
        optionB: "a + 4b",
        optionC: "3a + 4b",
        optionD: "a + 6b",
        correctAnswer: "A",
        weight: 25,
        sortOrder: 2,
      },
      {
        bankId: bank1.id,
        questionType: "PG",
        prompt: "Jika luas persegi adalah 144 cm persegi, maka kelilingnya adalah?",
        optionA: "36 cm",
        optionB: "48 cm",
        optionC: "52 cm",
        optionD: "64 cm",
        correctAnswer: "B",
        weight: 25,
        sortOrder: 3,
      },
      {
        bankId: bank1.id,
        questionType: "PG",
        prompt: "Rata-rata nilai dari data 70, 80, 90, 80 adalah?",
        optionA: "75",
        optionB: "78",
        optionC: "80",
        optionD: "85",
        correctAnswer: "C",
        weight: 25,
        sortOrder: 4,
      },
      {
        bankId: bank2.id,
        questionType: "PG",
        prompt: "Kalimat utama pada sebuah paragraf deduktif terletak pada?",
        optionA: "Akhir paragraf",
        optionB: "Awal paragraf",
        optionC: "Tengah paragraf",
        optionD: "Seluruh kalimat",
        correctAnswer: "B",
        weight: 25,
        sortOrder: 1,
      },
      {
        bankId: bank2.id,
        questionType: "PG",
        prompt: "Penulisan kata baku yang tepat sesuai ejaan bahasa Indonesia adalah?",
        optionA: "Aktifitas",
        optionB: "Nafas",
        optionC: "Apotik",
        optionD: "Analisis",
        correctAnswer: "D",
        weight: 25,
        sortOrder: 2,
      },
      {
        bankId: bank2.id,
        questionType: "PG",
        prompt: "Sinonim paling tepat untuk kata 'inovatif' adalah?",
        optionA: "Terbaru dan kreatif",
        optionB: "Tradisional",
        optionC: "Seragam",
        optionD: "Sederhana",
        correctAnswer: "A",
        weight: 25,
        sortOrder: 3,
      },
      {
        bankId: bank2.id,
        questionType: "PG",
        prompt: "Tujuan utama teks eksposisi bagi pembaca adalah?",
        optionA: "Menghibur dengan kisah fiksi",
        optionB: "Menjelaskan informasi dan pengetahuan secara objektif",
        optionC: "Menggambarkan suasana tempat",
        optionD: "Menceritakan kronologi sejarah pribadi",
        correctAnswer: "B",
        weight: 25,
        sortOrder: 4,
      },
    ])
      .returning();

    const bank1Qs = insertedQuestions.filter((q) => q.bankId === bank1.id);
    const bank2Qs = insertedQuestions.filter((q) => q.bankId === bank2.id);

    const [exam1, exam2] = await db
      .insert(schema.cbtExams)
      .values([
        {
          schoolId: bank1.schoolId,
          bankId: bank1.id,
          classroomId: cls1?.id ?? null,
          title: `PTS ${sub1.name} (${cls1?.name ?? "Semua Kelas"})`,
          examType: "UTS",
          token: "PTS742",
          durationMinutes: 60,
          passingScore: 75,
          startAt: "2026-11-30 07:30",
          endAt: "2026-11-30 23:59",
          status: "BERLANGSUNG",
        },
        {
          schoolId: bank2.schoolId,
          bankId: bank2.id,
          classroomId: cls2?.id ?? null,
          title: `Tryout ${sub2.name} (${cls2?.name ?? "Semua Kelas"})`,
          examType: "TRYOUT",
          token: "TRY819",
          durationMinutes: 45,
          passingScore: 75,
          startAt: "2026-11-28 08:00",
          endAt: "2026-11-28 10:00",
          status: "SELESAI",
        },
      ])
      .returning();

    const studentUsers = allUsers.filter((u) => u.role === "SISWA");
    if (studentUsers.length > 0 && bank1Qs.length >= 4 && bank2Qs.length >= 4) {
      const s1 = studentUsers[0];
      const s2 = studentUsers[1] ?? studentUsers[0];
      await db.insert(schema.cbtAttempts).values([
        {
          examId: exam1.id,
          studentUserId: s1.id,
          participantType: "SISWA",
          startedAt: "2026-11-30 08:05",
          status: "MENGERJAKAN",
          cheatCount: 1,
          cheatLog: "Keluar fokus jendela ujian (1x)",
          answersJson: {
            [String(bank1Qs[0].id)]: "C",
            [String(bank1Qs[1].id)]: "A",
          },
          score: 0,
        },
        {
          examId: exam1.id,
          studentUserId: s2.id,
          participantType: "SISWA",
          startedAt: "2026-11-30 07:35",
          finishedAt: "2026-11-30 08:18",
          status: "SELESAI",
          cheatCount: 0,
          answersJson: {
            [String(bank1Qs[0].id)]: "C",
            [String(bank1Qs[1].id)]: "A",
            [String(bank1Qs[2].id)]: "B",
            [String(bank1Qs[3].id)]: "C",
          },
          score: 100,
        },
        {
          examId: exam2.id,
          studentUserId: s1.id,
          participantType: "SISWA",
          startedAt: "2026-11-28 08:02",
          finishedAt: "2026-11-28 08:40",
          status: "SELESAI",
          cheatCount: 0,
          answersJson: {
            [String(bank2Qs[0].id)]: "B",
            [String(bank2Qs[1].id)]: "D",
            [String(bank2Qs[2].id)]: "A",
            [String(bank2Qs[3].id)]: "B",
          },
          score: 100,
        },
      ]);
    }
    console.log("Seeded Phase 3 CBT question banks, exams, and attempts.");
  }

  const [{ totalKkms }] = await db
    .select({ totalKkms: count() })
    .from(schema.eraporKkms);
  if (totalKkms === 0 && allSubjects.length > 0) {
    await db.insert(schema.eraporKkms).values(
      allSubjects.map((sub) => {
        const cls = allClassrooms.find((c) => c.schoolId === sub.schoolId);
        return {
          schoolId: sub.schoolId,
          subjectId: sub.id,
          gradeLevel: cls?.gradeLevel ?? "Umum",
          kkmScore: 75,
          weightDaily: 50,
          weightMidterm: 25,
          weightFinal: 25,
        };
      }),
    );
    console.log("Seeded Phase 3 E-Rapor KKMs.");
  }

  const [{ totalEraporSettings }] = await db
    .select({ totalEraporSettings: count() })
    .from(schema.eraporSettings);
  if (totalEraporSettings === 0 && allSchools.length > 0) {
    await db.insert(schema.eraporSettings).values(
      allSchools.map((sch) => {
        const ay = allAcademicYears.find((a) => a.schoolId === sch.id && a.isActive) ??
          allAcademicYears.find((a) => a.schoolId === sch.id);
        return {
          schoolId: sch.id,
          academicYearId: ay?.id ?? null,
          activeSemester: ay?.semester ?? "GANJIL",
          periodStart: "2026-07-13",
          periodEnd: "2026-12-18",
          reportIssueDate: "2026-12-19",
          issueCity: "Jakarta",
          principalNote: "Terus tingkatkan kedisiplinan, akhlak, dan capaian akademik.",
        };
      }),
    );
    console.log("Seeded Phase 3 E-Rapor unit settings.");
  }

  const [{ totalBoardingSettings }] = await db
    .select({ totalBoardingSettings: count() })
    .from(schema.boardingReportSettings);
  if (totalBoardingSettings === 0 && allSchools.length > 0) {
    await db.insert(schema.boardingReportSettings).values(
      allSchools.map((sch) => ({
        schoolId: sch.id,
        foundationTitle: foundation.name,
        madrasahName: `Madrasah Diniyah ${sch.name}`,
        nsm: `13123174000${sch.id}`,
        address: sch.address ?? foundation.address ?? "Jakarta Selatan",
        contact: foundation.phone ?? "0851-7974-3232",
        headmasterName: foundation.chairmanName ?? "Pengasuh Madrasah",
        headmasterNip: `19780101200501100${sch.id}`,
      })),
    );
    console.log("Seeded Phase 3 Boarding Report Diniyah settings.");
  }

  const [{ totalGuardians }] = await db
    .select({ totalGuardians: count() })
    .from(schema.studentGuardians);
  if (totalGuardians === 0 && allStudents.length > 0) {
    const guardianUser = allUsers.find((u) => u.role === "ORANG_TUA");
    const targetStudent =
      allStudents.find((s) => s.schoolId === guardianUser?.schoolId) ?? allStudents[0];
    if (guardianUser && targetStudent) {
      await db.insert(schema.studentGuardians).values({
        schoolId: targetStudent.schoolId,
        studentProfileId: targetStudent.id,
        guardianUserId: guardianUser.id,
        relationship: "AYAH",
        isPrimary: true,
      });
      console.log("Seeded Phase 3 Student-Guardian link.");
    }
  }

  // 27. Phase 4: Smart Accounting (Double-Entry Journals) & Canteen POS
  // CoA accounts were seeded insert-only in Step 20 without overwriting admin edits (DEF-034).
  const currentCoas = await db.select().from(schema.chartOfAccounts);
  const coaByCode = new Map(currentCoas.map((c) => [c.code, c]));

  const [{ totalAcctJournals }] = await db
    .select({ totalAcctJournals: count() })
    .from(schema.accountingJournals);
  if (totalAcctJournals === 0) {
    const adminUser = allUsers.find((u) => u.role === "SUPER_ADMIN") ?? allUsers[0];
    const primarySchool = allSchools.find((s) => s.level === "SMA") ?? allSchools[0];
    const coaKas = coaByCode.get("1-101")!;
    const coaBank = coaByCode.get("1-102")!;
    const coaSpp = coaByCode.get("4-101")!;
    const coaDsp = coaByCode.get("4-102")!;
    const coaKantinRev = coaByCode.get("4-106")!;
    const coaGaji = coaByCode.get("5-101")!;
    const coaOps = coaByCode.get("5-102")!;

    const sampleJournals = [
      {
        schoolId: primarySchool?.id ?? null,
        journalNo: "JRN-2026-0901",
        entryDate: "2026-09-10",
        description: "Penerimaan SPP Kolektif September",
        reference: "SPP-2026-09",
        sourceType: "CASH_IN",
        amount: 4500000,
        debitAccountId: coaBank.id,
        creditAccountId: coaSpp.id,
      },
      {
        schoolId: primarySchool?.id ?? null,
        journalNo: "JRN-2026-1001",
        entryDate: "2026-10-05",
        description: "Pembayaran Uang Gedung / DSP Siswa Baru",
        reference: "DSP-2026-10",
        sourceType: "CASH_IN",
        amount: 6000000,
        debitAccountId: coaBank.id,
        creditAccountId: coaDsp.id,
      },
      {
        schoolId: primarySchool?.id ?? null,
        journalNo: "JRN-2026-1002",
        entryDate: "2026-10-20",
        description: "Pembayaran Listrik, Internet & Pemeliharaan Lab",
        reference: "OPS-2026-10",
        sourceType: "CASH_OUT",
        amount: 1850000,
        debitAccountId: coaOps.id,
        creditAccountId: coaKas.id,
      },
      {
        schoolId: primarySchool?.id ?? null,
        journalNo: "JRN-2026-1101",
        entryDate: "2026-11-02",
        description: "Pembayaran Gaji & Honor Mengajar PTK",
        reference: "PAY-2026-11",
        sourceType: "CASH_OUT",
        amount: 5200000,
        debitAccountId: coaGaji.id,
        creditAccountId: coaBank.id,
      },
      {
        schoolId: primarySchool?.id ?? null,
        journalNo: "JRN-2026-1102",
        entryDate: "2026-11-28",
        description: "Setoran Bagi Hasil Operasional Kantin",
        reference: "KNT-2026-11",
        sourceType: "CANTEEN",
        amount: 350000,
        debitAccountId: coaKas.id,
        creditAccountId: coaKantinRev.id,
      },
    ];

    for (const j of sampleJournals) {
      const [inserted] = await db
        .insert(schema.accountingJournals)
        .values({
          schoolId: j.schoolId,
          journalNo: j.journalNo,
          entryDate: j.entryDate,
          description: j.description,
          reference: j.reference,
          sourceType: j.sourceType,
          totalAmount: j.amount,
          createdBy: adminUser?.id ?? null,
        })
        .returning();

      await db.insert(schema.accountingJournalLines).values([
        {
          journalId: inserted.id,
          accountId: j.debitAccountId,
          debit: j.amount,
          credit: 0,
          memo: j.description,
        },
        {
          journalId: inserted.id,
          accountId: j.creditAccountId,
          debit: 0,
          credit: j.amount,
          memo: j.description,
        },
      ]);
    }
    console.log("Seeded Phase 4 Smart Accounting double-entry journals.");
  }

  const [{ totalStands }] = await db
    .select({ totalStands: count() })
    .from(schema.canteenStands);
  if (totalStands === 0 && allSchools.length > 0) {
    const canteenSchool = allSchools.find((s) => s.level === "SMA") ?? allSchools[0];
    const [stand1, stand2] = await db
      .insert(schema.canteenStands)
      .values([
        {
          schoolId: canteenSchool.id,
          name: "Stand Dapur Bunda",
          ownerName: "Ibu Sari Rahayu",
          phone: "0812-8800-1101",
          commissionPct: 10,
          balance: 180000,
          isActive: true,
        },
        {
          schoolId: canteenSchool.id,
          name: "Kedai Sehat Cendekia",
          ownerName: "Bapak Anton Wijaya",
          phone: "0813-8800-2202",
          commissionPct: 10,
          balance: 90000,
          isActive: true,
        },
      ])
      .returning();

    const products = await db
      .insert(schema.canteenProducts)
      .values([
        { schoolId: canteenSchool.id, standId: stand1.id, sku: "KNT-01", name: "Nasi Soto Ayam", category: "MAKANAN", price: 15000, stock: 30, isActive: true },
        { schoolId: canteenSchool.id, standId: stand1.id, sku: "KNT-02", name: "Mie Goreng Komplit", category: "MAKANAN", price: 12000, stock: 25, isActive: true },
        { schoolId: canteenSchool.id, standId: stand1.id, sku: "KNT-03", name: "Roti Bakar Coklat Keju", category: "SNACK", price: 8000, stock: 40, isActive: true },
        { schoolId: canteenSchool.id, standId: stand2.id, sku: "KNT-04", name: "Jus Alpukat Segar", category: "MINUMAN", price: 10000, stock: 24, isActive: true },
        { schoolId: canteenSchool.id, standId: stand2.id, sku: "KNT-05", name: "Es Teh Manis", category: "MINUMAN", price: 5000, stock: 50, isActive: true },
        { schoolId: canteenSchool.id, standId: stand2.id, sku: "KNT-06", name: "Air Mineral 600ml", category: "MINUMAN", price: 4000, stock: 60, isActive: true },
      ])
      .returning();

    const buyerStudent =
      allStudents.find((s) => s.nis === "20261001") ??
      allStudents.find((s) => s.schoolId === canteenSchool.id) ??
      allStudents[0];
    const sitiBuyerStudent =
      allStudents.find((s) => s.nis === "20261002") ?? null;
    const cashierUser = allUsers.find((u) => u.role === "SUPER_ADMIN") ?? allUsers[0];
    await db.insert(schema.canteenSales).values([
      {
        schoolId: canteenSchool.id,
        standId: stand1.id,
        receiptNo: "POS-20261130-001",
        studentProfileId: buyerStudent?.id ?? null,
        buyerName: buyerStudent ? "Ali Akbar" : "Pembeli Tunai",
        paymentMethod: "TUNAI",
        totalAmount: 27000,
        commissionAmount: 2700,
        netStandAmount: 24300,
        itemsJson: [
          { productId: products[0].id, name: products[0].name, qty: 1, price: products[0].price },
          { productId: products[1].id, name: products[1].name, qty: 1, price: products[1].price },
        ],
        cashierId: cashierUser?.id ?? null,
      },
      {
        schoolId: canteenSchool.id,
        standId: stand2.id,
        receiptNo: "POS-20261130-002",
        studentProfileId: sitiBuyerStudent?.id ?? null,
        buyerName: "Siti Rahma",
        paymentMethod: "QRIS",
        totalAmount: 15000,
        commissionAmount: 1500,
        netStandAmount: 13500,
        itemsJson: [
          { productId: products[3].id, name: products[3].name, qty: 1, price: products[3].price },
          { productId: products[4].id, name: products[4].name, qty: 1, price: products[4].price },
        ],
        cashierId: cashierUser?.id ?? null,
      },
    ]);
    console.log("Seeded Phase 4 Canteen stands, products, and POS sales.");
  }

  // 28. Phase 5: Perpustakaan Digital, Sarpras, BK, E-Office & HRD Payroll
  const primaryPhase5School = allSchools.find((s) => s.level === "SMA") ?? allSchools[0];
  const adminUserP5 = allUsers.find((u) => u.role === "SUPER_ADMIN") ?? allUsers[0];

  if (primaryPhase5School) {
    const [{ totalLibSettings }] = await db
      .select({ totalLibSettings: count() })
      .from(schema.librarySettings);
    if (totalLibSettings === 0) {
      await db.insert(schema.librarySettings).values(
        allSchools.map((sch) => ({
          schoolId: sch.id,
          finePerDay: 1000,
          maxBooks: 3,
          maxDays: 7,
          lostBookFine: 50000,
          fineBillingType: "TUNAI",
        })),
      );
      console.log("Seeded Phase 5 Library settings per unit.");
    }

    const [{ totalLibCats }] = await db
      .select({ totalLibCats: count() })
      .from(schema.libraryCategories);
    if (totalLibCats === 0) {
      const [catSains, catSastra, catAgama] = await db
        .insert(schema.libraryCategories)
        .values([
          {
            schoolId: primaryPhase5School.id,
            code: "SAINS",
            name: "Sains & Matematika",
            description: "Buku teks pelajaran IPA, matematika, dan referensi ilmiah.",
          },
          {
            schoolId: primaryPhase5School.id,
            code: "SASTRA",
            name: "Bahasa & Sastra",
            description: "Karya fiksi sastra Indonesia, kamus, dan literasi membaca.",
          },
          {
            schoolId: primaryPhase5School.id,
            code: "AGAMA",
            name: "Pendidikan Agama & Akhlak",
            description: "Referensi keislaman, sirah nabawiyah, dan adab.",
          },
        ])
        .returning();

      const [rackA1, rackB2] = await db
        .insert(schema.libraryRacks)
        .values([
          {
            schoolId: primaryPhase5School.id,
            code: "R-A1",
            name: "Rak Utama A1",
            location: "Perpustakaan Lantai 1 Sayap Timur",
          },
          {
            schoolId: primaryPhase5School.id,
            code: "R-B2",
            name: "Rak Referensi B2",
            location: "Perpustakaan Lantai 1 Sayap Barat",
          },
        ])
        .returning();

      const [book1, book2] = await db
        .insert(schema.libraryBooks)
        .values([
          {
            schoolId: primaryPhase5School.id,
            categoryId: catSains.id,
            rackId: rackA1.id,
            code: "BK-MTK-001",
            isbn: "978-602-244-550-1",
            title: "Matematika SMA/MA Kurikulum Merdeka",
            author: "Tim Kemendikbudristek",
            publisher: "Pusat Perbukuan",
            publishYear: 2024,
            totalCopies: 15,
            availableCopies: 14,
          },
          {
            schoolId: primaryPhase5School.id,
            categoryId: catSastra.id,
            rackId: rackB2.id,
            code: "BK-SAS-002",
            isbn: "978-979-3062-79-2",
            title: "Laskar Pelangi (Edisi Literasi Sekolah)",
            author: "Andrea Hirata",
            publisher: "Bentang Pustaka",
            publishYear: 2020,
            totalCopies: 8,
            availableCopies: 8,
          },
          {
            schoolId: primaryPhase5School.id,
            categoryId: catAgama.id,
            rackId: rackB2.id,
            code: "BK-AGM-003",
            isbn: "978-602-7637-10-4",
            title: "Sirah Nabawiyah Ar-Rahiq Al-Makhtum",
            author: "Syaikh Shafiyyurrahman Al-Mubarakfuri",
            publisher: "Pustaka Al-Kautsar",
            publishYear: 2021,
            totalCopies: 10,
            availableCopies: 10,
          },
        ])
        .returning();

      await db.insert(schema.libraryEbooks).values([
        {
          schoolId: primaryPhase5School.id,
          categoryId: catSains.id,
          sourceType: "SEKOLAH",
          title: "Modul Praktikum Fisika Terpadu Kelas XI",
          author: "Tim Guru IPA Smart Cendekia",
          description: "Panduan praktikum mekanika, optik, dan gelombang untuk SMA.",
          fileUrl: "https://buku.kemdikbud.go.id/katalog/ipa-sma",
          coverUrl: null,
        },
        {
          schoolId: primaryPhase5School.id,
          categoryId: catSastra.id,
          sourceType: "ONLINE",
          title: "Pedoman Umum Ejaan Bahasa Indonesia & Literasi Digital",
          author: "Badan Pengembangan dan Pembinaan Bahasa",
          description: "Referensi daring terbuka penulisan karya ilmiah pelajar.",
          fileUrl: "https://ejaan.kemdikbud.go.id/",
          coverUrl: null,
        },
      ]);

      const borrower1 = allUsers.find((u) => u.username === "siswa") ?? allUsers[0];
      const borrower2 = allUsers.find((u) => u.username === "siswa_siti") ?? borrower1;
      await db.insert(schema.libraryLoans).values([
        {
          schoolId: primaryPhase5School.id,
          loanCode: "PJM-2026-0001",
          bookId: book1.id,
          borrowerUserId: borrower1.id,
          borrowerName: borrower1.name,
          loanDate: "2026-11-10",
          dueDate: "2026-11-17",
          returnDate: null,
          fineAmount: 0,
          status: "DIPINJAM",
        },
        {
          schoolId: primaryPhase5School.id,
          loanCode: "PJM-2026-0002",
          bookId: book2.id,
          borrowerUserId: borrower2.id,
          borrowerName: borrower2.name,
          loanDate: "2026-11-01",
          dueDate: "2026-11-08",
          returnDate: "2026-11-11",
          fineAmount: 3000,
          status: "KEMBALI",
        },
      ]);
      console.log("Seeded Phase 5 Library catalog, e-books, and loans.");
    }

    const [{ totalAssetCats }] = await db
      .select({ totalAssetCats: count() })
      .from(schema.assetCategories);
    if (totalAssetCats === 0) {
      const [catTik, catFur, catLab] = await db
        .insert(schema.assetCategories)
        .values([
          { schoolId: primaryPhase5School.id, code: "TIK", name: "Perangkat TIK & Multimedia" },
          { schoolId: primaryPhase5School.id, code: "FUR", name: "Meubelair & Ruang Kelas" },
          { schoolId: primaryPhase5School.id, code: "LAB", name: "Alat Laboratorium IPA" },
        ])
        .returning();

      const [assetProj] = await db
        .insert(schema.assets)
        .values([
          {
            schoolId: primaryPhase5School.id,
            categoryId: catTik.id,
            inventoryNo: "INV-2026-0001",
            name: "Proyektor Epson EB-X500",
            fundingSource: "BOS",
            location: "Ruang Tata Usaha / Multimedia",
            condition: "BAIK",
            quantity: 4,
            unitPrice: 5500000,
            acquiredDate: "2026-01-15",
            isDeleted: false,
          },
          {
            schoolId: primaryPhase5School.id,
            categoryId: catTik.id,
            inventoryNo: "INV-2026-0002",
            name: "Komputer All-in-One Lab CBT",
            fundingSource: "YAYASAN",
            location: "Laboratorium Komputer 1",
            condition: "BAIK",
            quantity: 20,
            unitPrice: 6800000,
            acquiredDate: "2025-08-10",
            isDeleted: false,
          },
          {
            schoolId: primaryPhase5School.id,
            categoryId: catFur.id,
            inventoryNo: "INV-2026-0003",
            name: "Set Meja Kursi Siswa Kayu Jati",
            fundingSource: "YAYASAN",
            location: "Gedung Kelas Utama X-XII",
            condition: "RUSAK_RINGAN",
            quantity: 36,
            unitPrice: 850000,
            acquiredDate: "2024-07-05",
            isDeleted: false,
          },
          {
            schoolId: primaryPhase5School.id,
            categoryId: catLab.id,
            inventoryNo: "INV-2026-0004",
            name: "Mikroskop Binokuler Olympus CX23",
            fundingSource: "HIBAH",
            location: "Laboratorium Biologi",
            condition: "SERVIS",
            quantity: 6,
            unitPrice: 4200000,
            acquiredDate: "2025-02-20",
            isDeleted: false,
          },
        ])
        .returning();

      await db.insert(schema.assetLoans).values({
        schoolId: primaryPhase5School.id,
        assetId: assetProj.id,
        borrowerName: "Budi Santoso, S.Pd.",
        quantity: 1,
        loanDate: "2026-11-28",
        expectedReturnDate: "2026-12-03",
        returnedDate: null,
        purpose: "Presentasi Kelas X-IPA-1",
        status: "DIPINJAM",
      });
      console.log("Seeded Phase 5 Sarpras asset categories, inventory, and loans.");
    }

    const [{ totalBkRules }] = await db.select({ totalBkRules: count() }).from(schema.bkRules);
    if (totalBkRules === 0) {
      const [r1, r2, r3] = await db
        .insert(schema.bkRules)
        .values([
          {
            schoolId: primaryPhase5School.id,
            name: "Terlambat hadir melebihi batas toleransi apel pagi",
            category: "RINGAN",
            points: 5,
            isActive: true,
          },
          {
            schoolId: primaryPhase5School.id,
            name: "Tidak mengenakan atribut seragam lengkap sesuai jadwal",
            category: "RINGAN",
            points: 10,
            isActive: true,
          },
          {
            schoolId: primaryPhase5School.id,
            name: "Meninggalkan jam pelajaran tanpa izin piket",
            category: "SEDANG",
            points: 25,
            isActive: true,
          },
          {
            schoolId: primaryPhase5School.id,
            name: "Pelanggaran tata tertib berat / perundungan",
            category: "BERAT",
            points: 50,
            isActive: true,
          },
        ])
        .returning();

      const smaStudents = allStudents.filter((s) => s.schoolId === primaryPhase5School.id);
      if (smaStudents.length > 0) {
        const stu1 = smaStudents[0];
        const stu2 = smaStudents[1] ?? smaStudents[0];
        await db.insert(schema.bkCases).values([
          {
            schoolId: primaryPhase5School.id,
            studentProfileId: stu1.id,
            ruleId: r1.id,
            occurredAt: "2026-11-22 07:25",
            points: r1.points,
            chronology: "Hadir melewati pukul 07.15 WIB saat kegiatan literasi pagi.",
            followUp: "Pembinaan lisan dan pengisian komitmen disiplin.",
            status: "SELESAI",
            recordedBy: adminUserP5?.id ?? null,
          },
          {
            schoolId: primaryPhase5School.id,
            studentProfileId: stu2.id,
            ruleId: r3.id ?? r2.id,
            occurredAt: "2026-11-27 10:15",
            points: r3.points ?? r2.points,
            chronology: "Tidak berada di ruang kelas saat pergantian jam pelajaran ke-4.",
            followUp: "Jadwal sesi konseling individu dan pemberitahuan wali kelas.",
            status: "PEMBINAAN",
            recordedBy: adminUserP5?.id ?? null,
          },
        ]);
      }
      console.log("Seeded Phase 5 BK rules and counseling cases.");
    }

    const [{ totalFormatSettings }] = await db
      .select({ totalFormatSettings: count() })
      .from(schema.letterFormatSettings);
    if (totalFormatSettings === 0) {
      await db.insert(schema.letterFormatSettings).values(
        allSchools.map((sch) => ({
          schoolId: sch.id,
          numberPattern: "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}",
          headerLayout: "LOGO_KIRI",
          headerTitle: `${foundation.name.toUpperCase()} - ${sch.name}`,
          headerSubtitle: sch.address ?? foundation.address ?? "Jakarta Selatan",
          footerNote: "Dokumen resmi dicetak melalui Sistem Tata Usaha Smart Cendekia.",
        })),
      );
      console.log("Seeded Phase 5 E-Office letterhead settings.");
    }

    const [{ totalLetterCats }] = await db
      .select({ totalLetterCats: count() })
      .from(schema.letterCategories);
    if (totalLetterCats === 0) {
      const [catUnd, catSk, catSkt] = await db
        .insert(schema.letterCategories)
        .values([
          {
            schoolId: primaryPhase5School.id,
            code: "UND",
            name: "Surat Undangan",
            description: "Undangan rapat dinas, komite, atau wali murid.",
          },
          {
            schoolId: primaryPhase5School.id,
            code: "SK",
            name: "Surat Keputusan",
            description: "SK kepanitiaan, pembagian tugas, dan ketetapan kepala sekolah.",
          },
          {
            schoolId: primaryPhase5School.id,
            code: "SKT",
            name: "Surat Keterangan",
            description: "Surat keterangan aktif siswa, berkelakuan baik, dan pengantar.",
          },
        ])
        .returning();

      await db.insert(schema.letterTemplates).values([
        {
          schoolId: primaryPhase5School.id,
          categoryId: catSkt.id,
          name: "Surat Keterangan Siswa Aktif",
          paperFormat: "A4",
          bodyHtml: [
            "Yang bertanda tangan di bawah ini menerangkan bahwa:",
            "Nama Lengkap : {{nama_penerima}}",
            "Nomor Surat  : {{nomor_surat}}",
            "Tanggal      : {{tanggal}}",
            "Perihal      : {{perihal}}",
            "",
            "Adalah benar peserta didik aktif pada tahun pelajaran berjalan.",
            "Demikian surat keterangan ini diterbitkan untuk dipergunakan sebagaimana mestinya.",
            "",
            "Hormat kami,",
            "{{penandatangan}}",
          ].join("\n"),
        },
        {
          schoolId: primaryPhase5School.id,
          categoryId: catUnd.id,
          name: "Surat Undangan Rapat Wali Murid",
          paperFormat: "F4",
          bodyHtml: [
            "Nomor  : {{nomor_surat}}",
            "Hal    : {{perihal}}",
            "Kepada : {{nama_penerima}}",
            "",
            "Dengan hormat, mengharap kehadiran Bapak/Ibu pada pertemuan koordinasi akademik.",
            "Tanggal Penerbitan: {{tanggal}}",
            "",
            "Mengetahui,",
            "{{penandatangan}}",
          ].join("\n"),
        },
      ]);

      await db.insert(schema.letters).values([
        {
          schoolId: primaryPhase5School.id,
          direction: "IN",
          categoryId: catUnd.id,
          letterNo: "421.3/118/DINAS-DIK/XI/2026",
          letterDate: "2026-11-18",
          senderOrRecipient: "Dinas Pendidikan Wilayah II",
          subject: "Undangan Rapat Koordinasi Asesmen Akhir Semester",
          signerName: "Kepala Bidang SMA",
          dispositionNote: "Disposisi ke Wakil Kepala Kurikulum untuk hadir.",
          status: "DISPOSISI",
        },
        {
          schoolId: primaryPhase5School.id,
          direction: "IN",
          categoryId: catSk.id,
          letterNo: "089/PUSKESMAS/KES/XI/2026",
          letterDate: "2026-11-24",
          senderOrRecipient: "Puskesmas Kecamatan Kebayoran",
          subject: "Jadwal Pemeriksaan Kesehatan Berkala Peserta Didik",
          signerName: "Kepala Puskesmas",
          dispositionNote: "Diteruskan ke Pembina UKS & BK.",
          status: "DITERIMA",
        },
        {
          schoolId: primaryPhase5School.id,
          direction: "OUT",
          categoryId: catSkt.id,
          letterNo: "001/SKT/SMA/XI/2026",
          letterDate: "2026-11-20",
          senderOrRecipient: "Ali Akbar (Kelas X-IPA-1)",
          subject: "Surat Keterangan Siswa Aktif Peserta Olimpiade Sains",
          signerName: "Dra. Siti Aminah, M.Pd.",
          status: "TERBIT",
        },
        {
          schoolId: primaryPhase5School.id,
          direction: "OUT",
          categoryId: catUnd.id,
          letterNo: "002/UND/SMA/XI/2026",
          letterDate: "2026-11-29",
          senderOrRecipient: "Seluruh Orang Tua / Wali Siswa Kelas XII",
          subject: "Undangan Sosialisasi Persiapan Ujian Akhir & SNBP",
          signerName: "Dra. Siti Aminah, M.Pd.",
          status: "DRAFT",
        },
      ]);
      console.log("Seeded Phase 5 E-Office categories, templates, and archives.");
    }

    const [{ totalSalarySettings }] = await db
      .select({ totalSalarySettings: count() })
      .from(schema.hrSalarySettings);
    if (totalSalarySettings === 0) {
      const roleTemplates = [
        { roleKey: "KEPALA_SEKOLAH", roleLabel: "Kepala Sekolah", baseSalary: 4500000, positionAllowance: 1500000, honorPerJtm: 40000, absencePenaltyPerDay: 75000 },
        { roleKey: "GURU", roleLabel: "Guru / Pengajar", baseSalary: 2800000, positionAllowance: 450000, honorPerJtm: 35000, absencePenaltyPerDay: 50000 },
        { roleKey: "WALI_KELAS", roleLabel: "Wali Kelas", baseSalary: 2900000, positionAllowance: 700000, honorPerJtm: 35000, absencePenaltyPerDay: 50000 },
        { roleKey: "TATA_USAHA", roleLabel: "Tata Usaha", baseSalary: 2500000, positionAllowance: 400000, honorPerJtm: 0, absencePenaltyPerDay: 45000 },
        { roleKey: "BENDAHARA_LEMBAGA", roleLabel: "Bendahara Lembaga", baseSalary: 3000000, positionAllowance: 650000, honorPerJtm: 0, absencePenaltyPerDay: 55000 },
        { roleKey: "USTADZ", roleLabel: "Ustadz / Pengajar", baseSalary: 2600000, positionAllowance: 450000, honorPerJtm: 32000, absencePenaltyPerDay: 45000 },
        { roleKey: "BK", roleLabel: "Bimbingan Konseling", baseSalary: 2750000, positionAllowance: 500000, honorPerJtm: 30000, absencePenaltyPerDay: 50000 },
        { roleKey: "PUSTAKAWAN", roleLabel: "Pustakawan", baseSalary: 2300000, positionAllowance: 350000, honorPerJtm: 0, absencePenaltyPerDay: 40000 },
        { roleKey: "SARPRAS", roleLabel: "Sarpras", baseSalary: 2400000, positionAllowance: 400000, honorPerJtm: 0, absencePenaltyPerDay: 45000 },
        { roleKey: "SATPAM", roleLabel: "Satpam / Security", baseSalary: 2200000, positionAllowance: 300000, honorPerJtm: 0, absencePenaltyPerDay: 40000 },
      ];
      await db.insert(schema.hrSalarySettings).values(
        allSchools.flatMap((sch) =>
          roleTemplates.map((rt) => ({
            schoolId: sch.id,
            roleKey: rt.roleKey,
            roleLabel: rt.roleLabel,
            baseSalary: rt.baseSalary,
            positionAllowance: rt.positionAllowance,
            honorPerJtm: rt.honorPerJtm,
            absencePenaltyPerDay: rt.absencePenaltyPerDay,
          })),
        ),
      );
      console.log("Seeded Phase 5 HR salary component settings.");
    }

    const [{ totalPayrolls }] = await db
      .select({ totalPayrolls: count() })
      .from(schema.hrPayrolls);
    if (totalPayrolls === 0) {
      const [allStaff, allTas, allSalaryCfg] = await Promise.all([
        db.select().from(schema.staffProfiles),
        db.select().from(schema.teachingAssignments),
        db.select().from(schema.hrSalarySettings),
      ]);
      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      const nowDate = new Date();
      const periodMonth = nowDate.getMonth() + 1;
      const periodYear = nowDate.getFullYear();

      const payrollRows = allStaff.map((st, idx) => {
        const staffUser = userMap.get(st.userId);
        const roleKey = staffUser?.role ?? "GURU";
        const cfg =
          allSalaryCfg.find(
            (c) => c.schoolId === st.schoolId && c.roleKey === roleKey,
          ) ??
          allSalaryCfg.find((c) => c.schoolId === st.schoolId);
        const rawJtm = allTas
          .filter((t) => t.schoolId === st.schoolId && t.teacherId === st.userId)
          .reduce((acc, row) => acc + row.weeklyHours, 0);
        const jtmCount = rawJtm > 0 ? rawJtm : 16;
        const baseSalary = cfg?.baseSalary ?? 2800000;
        const allowance = cfg?.positionAllowance ?? 450000;
        const jtmHonor = jtmCount * (cfg?.honorPerJtm ?? 35000);
        const presentDays = 22;
        const absentDays = 0;
        const deductions = 0;
        const takeHomePay = baseSalary + allowance + jtmHonor;
        return {
          schoolId: st.schoolId,
          staffProfileId: st.id,
          periodMonth,
          periodYear,
          jtmCount,
          presentDays,
          absentDays,
          baseSalary,
          allowance,
          jtmHonor,
          deductions,
          takeHomePay,
          status: idx === 0 ? "DIBAYAR" : "DRAFT",
          paidAt: idx === 0 ? new Date() : null,
        };
      });

      if (payrollRows.length > 0) {
        await db.insert(schema.hrPayrolls).values(payrollRows);
        console.log("Seeded Phase 5 HR current-period payroll batch.");
      }
    }
  }

  // 29. Phase 6: Admisi PPDB, CMS Website & LMS Role Portals
  const defaultGeoByLevel: Record<string, { lat: number; lng: number }> = {
    SD: { lat: -6.2615, lng: 106.8106 },
    SMP: { lat: -6.262, lng: 106.8112 },
    SMA: { lat: -6.2625, lng: 106.8118 },
  };
  for (const sch of allSchools) {
    if (sch.latitude === null || sch.longitude === null || sch.zoneRadiusM === null) {
      const geo = defaultGeoByLevel[sch.level] ?? { lat: -6.2618, lng: 106.811 };
      await db
        .update(schema.schools)
        .set({
          latitude: sch.latitude ?? geo.lat,
          longitude: sch.longitude ?? geo.lng,
          zoneRadiusM: sch.zoneRadiusM ?? 5000,
        })
        .where(eq(schema.schools.id, sch.id));
    }
  }

  const smpUnit = allSchools.find((s) => s.level === "SMP") ?? allSchools[0];
  const smaUnit = allSchools.find((s) => s.level === "SMA") ?? allSchools[0];
  const sdUnit = allSchools.find((s) => s.level === "SD") ?? allSchools[0];

  const [{ totalPpdbSettings }] = await db
    .select({ totalPpdbSettings: count() })
    .from(schema.ppdbSettings);
  if (totalPpdbSettings === 0 && allSchools.length > 0) {
    await db.insert(schema.ppdbSettings).values(
      allSchools.map((sch) => ({
        schoolId: sch.id,
        isOpen: true,
        maxZoneRadiusKm: 5,
        minAverageScore: 75,
        requireKk: true,
        requireAkta: true,
        requireRapor: true,
        requirePhoto: true,
        announcementNote:
          "Pengumuman seleksi tahap 1 diumumkan melalui Portal PPDB dan SMS/WhatsApp wali calon siswa.",
      })),
    );
    console.log("Seeded Phase 6 PPDB settings per unit.");
  }

  const [{ totalPpdbWaves }] = await db
    .select({ totalPpdbWaves: count() })
    .from(schema.ppdbWaves);
  if (totalPpdbWaves === 0 && smpUnit && smaUnit) {
    const [waveSmp1, waveSma1] = await db
      .insert(schema.ppdbWaves)
      .values([
        {
          schoolId: smpUnit.id,
          name: "Gelombang 1 (Jalur Zonasi & Prestasi)",
          academicYear: "2026/2027",
          startDate: "2026-11-01",
          endDate: "2026-12-20",
          quota: 60,
          registrationFee: 150000,
          isActive: true,
        },
        {
          schoolId: smaUnit.id,
          name: "Gelombang 1 (Reguler & Prestasi)",
          academicYear: "2026/2027",
          startDate: "2026-11-01",
          endDate: "2026-12-25",
          quota: 72,
          registrationFee: 200000,
          isActive: true,
        },
        {
          schoolId: smaUnit.id,
          name: "Gelombang 2 (Khusus Afirmasi & Pindahan)",
          academicYear: "2026/2027",
          startDate: "2027-01-05",
          endDate: "2027-02-15",
          quota: 36,
          registrationFee: 200000,
          isActive: false,
        },
      ])
      .returning();

    const calonUser = allUsers.find((u) => u.username === "calonsiswa");
    await db.insert(schema.ppdbApplicants).values([
      {
        schoolId: smpUnit.id,
        waveId: waveSmp1.id,
        userId: calonUser?.id ?? null,
        registrationNo: "PPDB-2026-0001",
        fullName: "Nadia Putri",
        nisn: "0134567801",
        gender: "P",
        originSchool: "SD NEGERI 1 Jakarta",
        track: "ZONASI",
        parentName: "Budi Hartono",
        parentPhone: "08160000001",
        address: "Jl. Kemang Timur No. 14, Jakarta Selatan",
        latitude: -6.2712,
        longitude: 106.8205,
        distanceKm: 1.45,
        reportScore: 88.5,
        cbtScore: 86,
        docKk: true,
        docAkta: true,
        docRapor: true,
        docPhoto: true,
        verificationStatus: "VERIFIED",
        selectionStatus: "MENUNGGU",
        verificationNote: "Seluruh berkas utama lengkap dan jarak zonasi memenuhi syarat.",
      },
      {
        schoolId: smpUnit.id,
        waveId: waveSmp1.id,
        userId: null,
        registrationNo: "PPDB-2026-0002",
        fullName: "Rafiandra Putra",
        nisn: "0134567802",
        gender: "L",
        originSchool: "SDIT Al-Azhar Selatan",
        track: "PRESTASI",
        parentName: "Herman Susanto",
        parentPhone: "08161112202",
        address: "Jl. Pejaten Barat No. 8, Pasar Minggu",
        latitude: -6.2835,
        longitude: 106.8301,
        distanceKm: 3.18,
        reportScore: 93.0,
        cbtScore: 90,
        docKk: true,
        docAkta: true,
        docRapor: true,
        docPhoto: true,
        verificationStatus: "VERIFIED",
        selectionStatus: "MENUNGGU",
        verificationNote: "Juara 2 OSN Matematika Tingkat Kota tervalidasi.",
      },
      {
        schoolId: smaUnit.id,
        waveId: waveSma1.id,
        userId: null,
        registrationNo: "PPDB-2026-0003",
        fullName: "Farah Kamilia",
        nisn: "0109988703",
        gender: "P",
        originSchool: "SMP NEGERI 1 Jakarta",
        track: "ZONASI",
        parentName: "Ahmad Zainuddin",
        parentPhone: "08162223303",
        address: "Jl. Cilandak Tengah No. 22",
        latitude: -6.2901,
        longitude: 106.7985,
        distanceKm: 3.41,
        reportScore: 86.2,
        cbtScore: 82,
        docKk: true,
        docAkta: true,
        docRapor: false,
        docPhoto: true,
        verificationStatus: "PENDING",
        selectionStatus: "MENUNGGU",
        verificationNote: "Menunggu unggahan scan rapor semester terakhir.",
      },
      {
        schoolId: smaUnit.id,
        waveId: waveSma1.id,
        userId: null,
        registrationNo: "PPDB-2026-0004",
        fullName: "Bagus Mahendra",
        nisn: "0109988704",
        gender: "L",
        originSchool: "SMP Harapan Bangsa",
        track: "AFIRMASI",
        parentName: "Slamet Widodo",
        parentPhone: "08163334404",
        address: "Jl. Ampera Raya No. 19",
        latitude: -6.2778,
        longitude: 106.8172,
        distanceKm: 1.81,
        reportScore: 84.0,
        cbtScore: 79,
        docKk: true,
        docAkta: true,
        docRapor: true,
        docPhoto: true,
        verificationStatus: "VERIFIED",
        selectionStatus: "DITERIMA",
        verificationNote: "Berkas jalur afirmasi diverifikasi lengkap.",
      },
    ]);

    const existingCbtExams = await db.select().from(schema.cbtExams);
    const smpCbtExam = existingCbtExams.find((e) => e.schoolId === smpUnit.id);
    const smaCbtExam = existingCbtExams.find((e) => e.schoolId === smaUnit.id);
    await db.insert(schema.ppdbSelectionExams).values([
      {
        schoolId: smpUnit.id,
        waveId: waveSmp1.id,
        cbtExamId: smpCbtExam?.id ?? null,
        title: "Tes Potensi Akademik & Literasi PPDB SMP",
        examDate: "2026-12-22",
        startTime: "08:30",
        durationMinutes: 90,
        passingScore: 72,
        roomName: "Lab Komputer Utama (CBT 1)",
        status: "TERJADWAL",
      },
      {
        schoolId: smaUnit.id,
        waveId: waveSma1.id,
        cbtExamId: smaCbtExam?.id ?? null,
        title: "Seleksi Akademik Terpadu PPDB SMA",
        examDate: "2026-12-27",
        startTime: "09:00",
        durationMinutes: 120,
        passingScore: 75,
        roomName: "Aula Multimedia Lantai 2",
        status: "TERJADWAL",
      },
    ]);
    console.log("Seeded Phase 6 PPDB waves, applicants, and selection exams.");
  }

  const [{ totalSliders }] = await db
    .select({ totalSliders: count() })
    .from(schema.cmsSliders);
  if (totalSliders === 0) {
    await db.insert(schema.cmsSliders).values([
      {
        foundationId: foundation.id,
        schoolId: null,
        eyebrow: "PENERIMAAN PESERTA DIDIK BARU 2026/2027",
        title: "Pendaftaran Siswa Baru Jenjang SD, SMP, dan SMA Telah Dibuka",
        subtitle:
          "Daftar mudah melalui Portal PPDB online dengan verifikasi berkas digital dan pemeringkatan transparan.",
        ctaLabel: "Informasi Pendaftaran",
        ctaHref: "/spmb",
        sortOrder: 1,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: smaUnit?.id ?? null,
        eyebrow: "PROGRAM AKADEMIK TERPADU",
        title: "Pembelajaran Berbasis Proyek, Literasi Digital & Penguatan Karakter",
        subtitle:
          "Menyiapkan lulusan berdaya saing tinggi menuju perguruan tinggi negeri dan unggulan nasional.",
        ctaLabel: "Profil Unit Sekolah",
        ctaHref: "/lembaga",
        sortOrder: 2,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: null,
        eyebrow: "LAYANAN ORANG TUA TRANSPARAN",
        title: "Pantau Presensi Gerbang & Tagihan Sekolah Secara Langsung",
        subtitle:
          "Notifikasi kehadiran harian, rapor belajar, serta pembayaran nontunai dalam satu portal wali.",
        ctaLabel: "Masuk Portal",
        ctaHref: "/login",
        sortOrder: 3,
        isActive: true,
      },
    ]);

    await db.insert(schema.cmsPrograms).values([
      {
        foundationId: foundation.id,
        schoolId: null,
        category: "AKADEMIK",
        title: "Kurikulum Merdeka & Literasi Numerasi",
        description:
          "Penguatan asesmen formatif dan pembelajaran terdiferensiasi di seluruh kelas SD, SMP, dan SMA.",
        highlightMetric: "100% Terakreditasi A",
        sortOrder: 1,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: null,
        category: "KEAGAMAAN",
        title: "Tahfidz Al-Quran & Pembinaan Akhlak Harian",
        description:
          "Program pembiasaan ibadah, tadarus pagi, dan evaluasi capaian hafalan terstruktur.",
        highlightMetric: "Target 5 Juz Lulus",
        sortOrder: 2,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: smaUnit?.id ?? null,
        category: "RISET & TEKNOLOGI",
        title: "Klub Olimpiade Sains & Informatika Terpadu",
        description:
          "Bimbingan intensif OSN, robotika dasar, dan pengembangan proyek sains terapan.",
        highlightMetric: "28 Medali Kota/Provinsi",
        sortOrder: 3,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: smpUnit?.id ?? null,
        category: "BAHASA",
        title: "Kelas Bahasa Inggris & Public Speaking",
        description:
          "Praktik komunikasi aktif mingguan, debat pelajar, dan literasi karya tulis.",
        highlightMetric: "3 Sesi / Pekan",
        sortOrder: 4,
        isActive: true,
      },
    ]);

    await db.insert(schema.cmsTeams).values([
      {
        foundationId: foundation.id,
        schoolId: null,
        fullName: foundation.chairmanName ?? "Dr. H. Ahmad Fauzi, M.Pd.",
        roleTitle: "Ketua Yayasan",
        division: "PIMPINAN",
        bio: "Memimpin tata kelola strategis pendidikan lintas jenjang dan pengembangan mutu yayasan.",
        sortOrder: 1,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: smaUnit?.id ?? null,
        fullName: "Dra. Siti Aminah, M.Pd.",
        roleTitle: "Kepala SMA Negeri 1",
        division: "KEPALA_UNIT",
        bio: "Koordinator program unggulan SMA dan persiapan perguruan tinggi.",
        sortOrder: 2,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: smpUnit?.id ?? null,
        fullName: "H. Ridwan Kamil, S.Pd.",
        roleTitle: "Kepala SMP Negeri 1",
        division: "KEPALA_UNIT",
        bio: "Pembina kurikulum penguatan literasi dan karakter pelajar menengah.",
        sortOrder: 3,
        isActive: true,
      },
      {
        foundationId: foundation.id,
        schoolId: sdUnit?.id ?? null,
        fullName: "Nurul Hidayah, M.Pd.",
        roleTitle: "Kepala SD Negeri 1",
        division: "KEPALA_UNIT",
        bio: "Fokus pada fondasi numerasi, literasi dini, dan sekolah ramah anak.",
        sortOrder: 4,
        isActive: true,
      },
    ]);

    console.log("Seeded Phase 6 CMS sliders, programs, and leadership teams.");
  }

  const [{ totalMading }] = await db
    .select({ totalMading: count() })
    .from(schema.madingSubmissions);
  if (totalMading === 0 && smaUnit) {
    const aliUser = allUsers.find((u) => u.username === "siswa");
    const sitiUser = allUsers.find((u) => u.username === "siswa_siti");
    await db.insert(schema.madingSubmissions).values([
      {
        schoolId: smaUnit.id,
        authorUserId: aliUser?.id ?? null,
        authorName: aliUser?.name ?? "Ali Akbar",
        classroomLabel: "X-IPA-1",
        category: "OPINI",
        title: "Membangun Budaya Membaca 15 Menit Sebelum Jam Pertama",
        content:
          "Kebiasaan membaca buku non-pelajaran di pagi hari membantu siswa lebih siap berpikir kritis sebelum memasuki materi sains dan matematika.",
        status: "APPROVED",
        moderatorNote: "Artikel inspiratif, layak terbit di papan mading digital.",
        moderatedBy: adminUserP5?.id ?? null,
        moderatedAt: new Date(),
      },
      {
        schoolId: smaUnit.id,
        authorUserId: sitiUser?.id ?? null,
        authorName: sitiUser?.name ?? "Siti Rahma",
        classroomLabel: "X-IPA-1",
        category: "PRESTASI",
        title: "Catatan Lapangan Persiapan Lomba Karya Ilmiah Remaja 2026",
        content:
          "Tim riset siswa kelas X merancang prototipe penyaring air sederhana memanfaatkan arang aktif dan pasir kuarsa untuk proyek sekolah hijau.",
        status: "PENDING",
      },
      {
        schoolId: smaUnit.id,
        authorUserId: aliUser?.id ?? null,
        authorName: aliUser?.name ?? "Ali Akbar",
        classroomLabel: "X-IPA-1",
        category: "KARYA_SASTRA",
        title: "Puisi: Lentera Pagi di Halaman Sekolah",
        content:
          "Karya puisi bertema semangat menuntut ilmu di lingkungan sekolah terpadu.",
        status: "REJECTED",
        moderatorNote: "Mohon lengkapi minimal tiga bait agar sesuai ketentuan buletin.",
        moderatedBy: adminUserP5?.id ?? null,
        moderatedAt: new Date(),
      },
    ]);
    console.log("Seeded Phase 6 student mading submissions.");
  }

  const [{ totalLmsMaterials }] = await db
    .select({ totalLmsMaterials: count() })
    .from(schema.lmsMaterials);
  if (totalLmsMaterials === 0 && smaUnit) {
    const teacherGuru = allUsers.find((u) => u.username === "guru") ?? allUsers[0];
    const smaSubjects = allSubjects.filter((s) => s.schoolId === smaUnit.id);
    const subj1 = smaSubjects[0] ?? allSubjects[0];
    const subj2 = smaSubjects[1] ?? subj1;
    const smaClass = allClassrooms.find((c) => c.schoolId === smaUnit.id) ?? allClassrooms[0];

    if (subj1) {
      const [mat1, , mat3] = await db
        .insert(schema.lmsMaterials)
        .values([
          {
            schoolId: smaUnit.id,
            subjectId: subj1.id,
            classroomId: smaClass?.id ?? null,
            teacherUserId: teacherGuru.id,
            title: `Modul 1: Pengantar Konsep Dasar ${subj1.name}`,
            materialType: "MODUL",
            contentSummary:
              "Ringkasan konsep inti bab pertama, contoh pembahasan soal terstruktur, dan latihan pemahaman mandiri.",
            resourceUrl: "https://buku.kemdikbud.go.id/",
            dueDate: null,
            isPublished: true,
          },
          {
            schoolId: smaUnit.id,
            subjectId: subj2?.id ?? subj1.id,
            classroomId: smaClass?.id ?? null,
            teacherUserId: teacherGuru.id,
            title: `Video Pembahasan Kasus ${subj2?.name ?? subj1.name}`,
            materialType: "VIDEO",
            contentSummary:
              "Penjelasan visual langkah demi langkah penyusunan argumentasi dan pemecahan masalah.",
            resourceUrl: "https://rumah.belajar.kemdikbud.go.id/",
            dueDate: null,
            isPublished: true,
          },
          {
            schoolId: smaUnit.id,
            subjectId: subj1.id,
            classroomId: smaClass?.id ?? null,
            teacherUserId: teacherGuru.id,
            title: `Tugas Terstruktur 1: Analisis Soal ${subj1.name}`,
            materialType: "TUGAS",
            contentSummary:
              "Kerjakan 5 soal uraian aplikasi materi di buku tugas lalu tuliskan ringkasan jawaban pada kolom pengumpulan.",
            resourceUrl: null,
            dueDate: "2026-12-15",
            isPublished: true,
          },
        ])
        .returning();

      const aliStudent = allStudents.find((s) => s.schoolId === smaUnit.id) ?? allStudents[0];
      if (aliStudent && mat3) {
        await db.insert(schema.lmsSubmissions).values({
          materialId: mat3.id,
          studentProfileId: aliStudent.id,
          answerText:
            "Ringkasan jawaban nomor 1 sampai 5 sudah diselesaikan sesuai rumus gradien dan persamaan garis lurus.",
          attachmentUrl: null,
          score: 92,
          feedback: "Langkah pengerjaan rapi dan hasil akhir tepat.",
          status: "DINILAI",
        });
      }
      if (mat1) {
        console.log("Seeded Phase 6 LMS materials and student submission.");
      }
    }
  }

  // 30. Phase 7: App Theme, Maintenance Logs & 4-Language Translations
  const [{ totalThemes }] = await db
    .select({ totalThemes: count() })
    .from(schema.appThemeSettings);
  if (totalThemes === 0) {
    await db.insert(schema.appThemeSettings).values({
      foundationId: foundation.id,
      accentPreset: "EMERALD",
      radiusPreset: "MD",
      sidebarStyle: "INSET",
      defaultMode: "SYSTEM",
      updatedBy: adminUserP5?.id ?? null,
    });
    console.log("Seeded Phase 7 App Theme settings.");
  }

  const [{ totalMaint }] = await db
    .select({ totalMaint: count() })
    .from(schema.systemMaintenanceLogs);
  if (totalMaint === 0) {
    await db.insert(schema.systemMaintenanceLogs).values([
      {
        taskType: "MIGRATE",
        status: "SUCCESS",
        summary: "Skema database PostgreSQL/PGlite terverifikasi aktif untuk Fase 0-7.",
        detailsJson: { totalPhases: 7 },
        executedBy: adminUserP5?.id ?? null,
      },
      {
        taskType: "STORAGE_LINK",
        status: "SUCCESS",
        summary: "Direktori penyimpanan statis public/uploads terverifikasi siap baca/tulis.",
        detailsJson: { directory: "public/uploads", writable: true },
        executedBy: adminUserP5?.id ?? null,
      },
      {
        taskType: "CLEAR_CACHE",
        status: "SUCCESS",
        summary: "Revalidasi rute tata letak aplikasi dan publik selesai tanpa kendala.",
        detailsJson: { scope: "layout" },
        executedBy: adminUserP5?.id ?? null,
      },
      {
        taskType: "BACKUP",
        status: "SUCCESS",
        summary: "Snapshot konfigurasi dasar yayasan tercatat dalam log sistem.",
        detailsJson: { trigger: "seed_baseline" },
        executedBy: adminUserP5?.id ?? null,
      },
    ]);
    console.log("Seeded Phase 7 Maintenance baseline logs.");
  }

  const [{ totalTrans }] = await db
    .select({ totalTrans: count() })
    .from(schema.customTranslations);
  if (totalTrans === 0) {
    await db.insert(schema.customTranslations).values([
      {
        keyCode: "shell.overview",
        groupName: "SHELL",
        valueId: "Ringkasan",
        valueEn: "Overview",
        valuePt: "Visao Geral",
        valueTet: "Rezumu",
      },
      {
        keyCode: "shell.search",
        groupName: "SHELL",
        valueId: "Cari modul...",
        valueEn: "Search module...",
        valuePt: "Pesquisar modulo...",
        valueTet: "Buka modulu...",
      },
      {
        keyCode: "shell.notifications",
        groupName: "SHELL",
        valueId: "Antrean Tindakan",
        valueEn: "Action Queue",
        valuePt: "Fila de Acoes",
        valueTet: "Lista Asaun",
      },
      {
        keyCode: "shell.notifications_empty",
        groupName: "SHELL",
        valueId: "Semua antrean bersih. Tidak ada tindakan tertunda.",
        valueEn: "All clear. No pending actions in queue.",
        valuePt: "Tudo limpo. Nenhuma acao pendente.",
        valueTet: "Hotu moos ona. La iha asaun pendente.",
      },
      {
        keyCode: "shell.profile",
        groupName: "SHELL",
        valueId: "Profil & Sandi",
        valueEn: "Profile & Password",
        valuePt: "Perfil e Senha",
        valueTet: "Perfil no Senha",
      },
      {
        keyCode: "shell.logout",
        groupName: "SHELL",
        valueId: "Keluar dari Sistem",
        valueEn: "Sign Out",
        valuePt: "Sair do Sistema",
        valueTet: "Sai husi Sistema",
      },
      {
        keyCode: "shell.filter_menu",
        groupName: "SHELL",
        valueId: "Filter menu...",
        valueEn: "Filter menu...",
        valuePt: "Filtrar menu...",
        valueTet: "Filtra menu...",
      },
      {
        keyCode: "nav.dashboard",
        groupName: "NAV",
        valueId: "Dasbor Integrasi",
        valueEn: "Executive Dashboard",
        valuePt: "Painel Executivo",
        valueTet: "Painel Ezekutivu",
      },
      {
        keyCode: "nav.calendar",
        groupName: "NAV",
        valueId: "Smart Kalender",
        valueEn: "Smart Calendar",
        valuePt: "Calendario Escolar",
        valueTet: "Kalendariu Eskolar",
      },
      {
        keyCode: "nav.academic",
        groupName: "NAV",
        valueId: "Manajemen KBM",
        valueEn: "Academic Operations",
        valuePt: "Gestao Academica",
        valueTet: "Jestaun Akademika",
      },
      {
        keyCode: "nav.finance",
        groupName: "NAV",
        valueId: "Manajemen Keuangan",
        valueEn: "Finance & Accounting",
        valuePt: "Financas e Contabilidade",
        valueTet: "Finansas no Kontabilidade",
      },
      {
        keyCode: "nav.operational",
        groupName: "NAV",
        valueId: "Manajemen Operasional",
        valueEn: "School Operations",
        valuePt: "Operacoes Escolares",
        valueTet: "Operasaun Eskola",
      },
      {
        keyCode: "nav.ppdb",
        groupName: "NAV",
        valueId: "Admisi & PPDB",
        valueEn: "Admissions & PPDB",
        valuePt: "Admissoes",
        valueTet: "Admisaun",
      },
      {
        keyCode: "nav.library",
        groupName: "NAV",
        valueId: "Perpustakaan Digital",
        valueEn: "Digital Library",
        valuePt: "Biblioteca Digital",
        valueTet: "Biblioteka Digital",
      },
      {
        keyCode: "nav.hr",
        groupName: "NAV",
        valueId: "Human Resources (HRD)",
        valueEn: "HR & Payroll",
        valuePt: "Recursos Humanos",
        valueTet: "Rekursu Umanu",
      },
      {
        keyCode: "nav.settings",
        groupName: "NAV",
        valueId: "Pengaturan Sistem",
        valueEn: "System Settings",
        valuePt: "Configuracoes",
        valueTet: "Konfigurasaun",
      },
    ]);
    console.log("Seeded Phase 7 4-language translations (ID/EN/PT/Tetun).");
  }

  console.log("Phase 0 + Phase 1 + Phase 2 + Phase 3 + Phase 4 + Phase 5 + Phase 6 + Phase 7 seed complete.");
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
