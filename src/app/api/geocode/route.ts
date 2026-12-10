import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

type NominatimItem = {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
};

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 140);
  if (q.length < 2) {
    return NextResponse.json({ ok: true, results: [] });
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("addressdetails", "0");

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "SMART-EMIS-EduRoom/1.0 (school-location-picker)",
        Accept: "application/json",
        "Accept-Language": "id,en",
      },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, message: "Layanan pencarian peta sedang sibuk. Silakan klik langsung pada peta." },
        { status: 502 },
      );
    }

    const raw = (await res.json()) as NominatimItem[];
    const results = (Array.isArray(raw) ? raw : [])
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !item.display_name) {
          return null;
        }
        return {
          id: String(item.place_id ?? `${lat},${lng}`),
          label: item.display_name,
          lat,
          lng,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return NextResponse.json({ ok: true, results });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Gagal menghubungi layanan peta. Klik langsung pada peta untuk menentukan titik." },
      { status: 504 },
    );
  }
}
