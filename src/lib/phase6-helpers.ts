// Pure client-safe constants and calculations for Phase 6 (PPDB, CMS & Portals).

export const PPDB_TRACKS = ["ZONASI", "PRESTASI", "AFIRMASI", "PINDAHAN"] as const;
export type PpdbTrack = (typeof PPDB_TRACKS)[number];

export const PPDB_VERIF_STATUSES = ["PENDING", "VERIFIED", "REJECTED"] as const;
export type PpdbVerifStatus = (typeof PPDB_VERIF_STATUSES)[number];

export const PPDB_SELECTION_STATUSES = [
  "MENUNGGU",
  "DITERIMA",
  "CADANGAN",
  "TIDAK_LULUS",
] as const;
export type PpdbSelectionStatus = (typeof PPDB_SELECTION_STATUSES)[number];

export const PPDB_EXAM_STATUSES = ["TERJADWAL", "BERLANGSUNG", "SELESAI"] as const;
export type PpdbExamStatus = (typeof PPDB_EXAM_STATUSES)[number];

export const CMS_POST_CATS = ["PENGUMUMAN", "AGENDA", "BERITA"] as const;
export type CmsPostCategory = (typeof CMS_POST_CATS)[number];

export const CMS_PROGRAM_CATS = [
  "AKADEMIK",
  "KEAGAMAAN",
  "RISET & TEKNOLOGI",
  "BAHASA",
  "EKSTRAKURIKULER",
] as const;

export const CMS_TEAM_DIVISIONS = [
  "PIMPINAN",
  "KEPALA_UNIT",
  "KOMITE",
  "STAF_YAYASAN",
] as const;

export const MADING_CATEGORIES = [
  "OPINI",
  "KARYA_SASTRA",
  "PRESTASI",
  "DOKUMENTASI",
] as const;

export const MADING_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type MadingStatus = (typeof MADING_STATUSES)[number];

export const LMS_MATERIAL_TYPES = ["MODUL", "VIDEO", "TUGAS"] as const;
export type LmsMaterialType = (typeof LMS_MATERIAL_TYPES)[number];

/** Great-circle Haversine distance in kilometers (clamped for antipodal points, rounded to 2 decimal places). */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const rKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const rawA =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  // Clamp to [0, 1] to avoid floating-point NaN at antipodal points (DEF-025)
  const a = Math.min(1, Math.max(0, rawA));
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(rKm * c * 100) / 100;
}

/**
 * Composite admission selection score combining zonasi proximity, report average, and CBT result.
 * - Missing coordinates or distance outside maxZoneRadiusKm yield 0 proximity points (no free bonus).
 * - When CBT is active for the school (requireCbt=true), skipping CBT scores 0 on the CBT component
 *   instead of outranking applicants who completed CBT (DEF-025).
 */
export function computePpdbCompositeScore(input: {
  track: string;
  distanceKm: number | null;
  maxZoneRadiusKm: number;
  reportScore: number;
  cbtScore: number | null;
  requireCbt?: boolean;
}): number {
  const report = Math.min(100, Math.max(0, Number.isFinite(input.reportScore) ? input.reportScore : 0));
  const academic =
    input.cbtScore !== null
      ? report * 0.5 + Math.min(100, Math.max(0, input.cbtScore)) * 0.5
      : input.requireCbt
        ? report * 0.5
        : report;

  if (input.track === "ZONASI") {
    const radius = Math.max(0.5, input.maxZoneRadiusKm || 5);
    const proximity =
      input.distanceKm === null || !Number.isFinite(input.distanceKm) || input.distanceKm > radius
        ? 0
        : Math.max(0, 100 - (Math.max(0, input.distanceKm) / radius) * 55);
    return Math.round((proximity * 0.6 + academic * 0.4) * 100) / 100;
  }
  return Math.round(academic * 100) / 100;
}

export function slugifyTitle(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return base || `halaman-${Date.now()}`;
}
