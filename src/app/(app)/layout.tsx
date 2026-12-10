import { and, asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { canAccess, navFor } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  getAppThemeSetting,
  getLocaleFromCookie,
  getTranslationDictionary,
} from "@/lib/phase7-queries";
import { getFoundationInfo } from "@/lib/site-data";
import { AppShell, type ShellNotification } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const global = isGlobalRole(user.role);
  const activeSchoolId = await getActiveSchoolScope(user);

  const canVerif = canAccess(user, "/keuangan/verifikasi-online");
  const canLeave = canAccess(user, "/akademik/absensi/monitoring-izin");
  const canGuest = canAccess(user, "/pimpinan/tamu");

  const [
    foundation,
    schoolList,
    pendingVerifRows,
    pendingLeaveRows,
    activeGuestRows,
    themeSetting,
    activeLocale,
    translationData,
  ] = await Promise.all([
      getFoundationInfo(),
      global
        ? db
            .select({
              id: schema.schools.id,
              name: schema.schools.name,
              level: schema.schools.level,
            })
            .from(schema.schools)
            .orderBy(asc(schema.schools.id))
        : user.schoolId
          ? db
              .select({
                id: schema.schools.id,
                name: schema.schools.name,
                level: schema.schools.level,
              })
              .from(schema.schools)
              .where(eq(schema.schools.id, user.schoolId))
          : Promise.resolve([]),
      canVerif
        ? activeSchoolId
          ? db
              .select({ total: count() })
              .from(schema.onlinePaymentVerifications)
              .where(
                and(
                  eq(schema.onlinePaymentVerifications.schoolId, activeSchoolId),
                  eq(schema.onlinePaymentVerifications.status, "PENDING"),
                ),
              )
          : global
            ? db
                .select({ total: count() })
                .from(schema.onlinePaymentVerifications)
                .where(eq(schema.onlinePaymentVerifications.status, "PENDING"))
            : Promise.resolve([])
        : Promise.resolve([]),
      canLeave
        ? activeSchoolId
          ? db
              .select({ total: count() })
              .from(schema.leaveRequests)
              .where(
                and(
                  eq(schema.leaveRequests.schoolId, activeSchoolId),
                  eq(schema.leaveRequests.status, "PENDING"),
                ),
              )
          : global
            ? db
                .select({ total: count() })
                .from(schema.leaveRequests)
                .where(eq(schema.leaveRequests.status, "PENDING"))
            : Promise.resolve([])
        : Promise.resolve([]),
      canGuest
        ? activeSchoolId
          ? db
              .select({ total: count() })
              .from(schema.guestLogs)
              .where(
                and(
                  eq(schema.guestLogs.schoolId, activeSchoolId),
                  eq(schema.guestLogs.status, "INSIDE"),
                ),
              )
          : global
            ? db
                .select({ total: count() })
                .from(schema.guestLogs)
                .where(eq(schema.guestLogs.status, "INSIDE"))
            : Promise.resolve([])
        : Promise.resolve([]),
      getAppThemeSetting(),
      getLocaleFromCookie(),
      getTranslationDictionary(),
    ]);

  const notifications: ShellNotification[] = [];
  const verifCount = Number(pendingVerifRows[0]?.total ?? 0);
  if (verifCount > 0) {
    notifications.push({
      id: "verif-online",
      title: "Verifikasi Pembayaran Online",
      detail: `${verifCount} bukti transfer menunggu persetujuan`,
      href: "/keuangan/verifikasi-online",
      count: verifCount,
    });
  }
  const leaveCount = Number(pendingLeaveRows[0]?.total ?? 0);
  if (leaveCount > 0) {
    notifications.push({
      id: "leave-pending",
      title: "Pengajuan Izin PTK",
      detail: `${leaveCount} pengajuan izin menunggu tinjauan`,
      href: "/akademik/absensi/monitoring-izin",
      count: leaveCount,
    });
  }
  const guestCount = Number(activeGuestRows[0]?.total ?? 0);
  if (guestCount > 0) {
    notifications.push({
      id: "guest-inside",
      title: "Tamu di Area Sekolah",
      detail: `${guestCount} tamu sedang berkunjung (status INSIDE)`,
      href: "/pimpinan/tamu",
      count: guestCount,
    });
  }

  const sections = navFor(user);

  return (
    <AppShell
      user={user}
      schools={schoolList}
      activeSchoolId={activeSchoolId}
      sections={sections}
      foundationName={foundation.shortName}
      brandTitle={foundation.shortName}
      brandSubtitle={foundation.systemName}
      versionTag={foundation.versionTag}
      notifications={notifications}
      activeLocale={activeLocale}
      translations={translationData.dict}
      themeAccent={themeSetting.accentPreset}
      themeRadius={themeSetting.radiusPreset}
      sidebarStyle={themeSetting.sidebarStyle}
    >
      {children}
    </AppShell>
  );
}
