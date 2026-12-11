"use client";

import * as React from "react";
import type * as LeafletNS from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type GeoSearchResult = {
  id: string;
  label: string;
  lat: number;
  lng: number;
};

// Default map center: Indonesia / Timor-Leste corridor (Jakarta fallback if empty)
const DEFAULT_LAT = -6.2088;
const DEFAULT_LNG = 106.8456;

function parseCoord(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function buildPinIcon(L: typeof LeafletNS) {
  return L.divIcon({
    className: "eduroom-map-pin",
    html: `<div style="position:relative;width:30px;height:38px;display:flex;align-items:center;justify-content:center;">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 32" width="30" height="38" style="filter:drop-shadow(0 3px 5px rgba(0,0,0,0.45));">
        <path d="M12 1C5.925 1 1 5.925 1 12c0 7.5 11 19 11 19s11-11.5 11-19C23 5.925 18.075 1 12 1z" fill="#059669" stroke="#ffffff" stroke-width="2"/>
        <circle cx="12" cy="11.5" r="4" fill="#ffffff"/>
      </svg>
    </div>`,
    iconSize: [30, 38],
    iconAnchor: [15, 37],
  });
}

export function SchoolMapPicker({
  latitude,
  longitude,
  zoneRadiusM,
  onPick,
}: {
  latitude: string;
  longitude: string;
  zoneRadiusM: string;
  onPick: (lat: number, lng: number) => void;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const leafletRef = React.useRef<typeof LeafletNS | null>(null);
  const mapRef = React.useRef<LeafletNS.Map | null>(null);
  const markerRef = React.useRef<LeafletNS.Marker | null>(null);
  const circleRef = React.useRef<LeafletNS.Circle | null>(null);
  const onPickRef = React.useRef(onPick);
  onPickRef.current = onPick;

  const [ready, setReady] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [results, setResults] = React.useState<GeoSearchResult[]>([]);
  const [locating, setLocating] = React.useState(false);

  const parsedLat = parseCoord(latitude);
  const parsedLng = parseCoord(longitude);
  const hasCoord =
    parsedLat !== null &&
    parsedLng !== null &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const parsedRadius = (() => {
    const n = Number(zoneRadiusM);
    return Number.isFinite(n) && n >= 10 ? Math.min(n, 50000) : 150;
  })();

  const placePin = React.useCallback(
    (lat: number, lng: number, radius: number, panToPoint = false) => {
      const L = leafletRef.current;
      const map = mapRef.current;
      if (!L || !map) return;

      const latlng: [number, number] = [lat, lng];
      if (!markerRef.current) {
        const marker = L.marker(latlng, {
          draggable: true,
          icon: buildPinIcon(L),
        }).addTo(map);
        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          const rLat = Number(pos.lat.toFixed(6));
          const rLng = Number(pos.lng.toFixed(6));
          circleRef.current?.setLatLng([rLat, rLng]);
          onPickRef.current(rLat, rLng);
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng(latlng);
      }

      if (!circleRef.current) {
        circleRef.current = L.circle(latlng, {
          radius,
          color: "#059669",
          fillColor: "#10b981",
          fillOpacity: 0.16,
          weight: 2,
        }).addTo(map);
      } else {
        circleRef.current.setLatLng(latlng);
        circleRef.current.setRadius(radius);
      }

      if (panToPoint) {
        const targetZoom = Math.max(map.getZoom(), 16);
        map.setView(latlng, targetZoom, { animate: true });
      }
    },
    [],
  );

  // Initialize Leaflet map client-side only
  React.useEffect(() => {
    let mounted = true;
    let resizeTimer: number | null = null;
    const el = containerRef.current;
    if (!el) return;

    void import("leaflet").then((mod) => {
      if (!mounted || !containerRef.current) return;
      const L = (mod.default ?? mod) as typeof LeafletNS;
      leafletRef.current = L;

      const initLat = hasCoord ? parsedLat! : DEFAULT_LAT;
      const initLng = hasCoord ? parsedLng! : DEFAULT_LNG;
      const initZoom = hasCoord ? 16 : 12;

      const map = L.map(containerRef.current, {
        center: [initLat, initLng],
        zoom: initZoom,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      map.on("click", (ev: LeafletNS.LeafletMouseEvent) => {
        const rLat = Number(ev.latlng.lat.toFixed(6));
        const rLng = Number(ev.latlng.lng.toFixed(6));
        onPickRef.current(rLat, rLng);
      });

      mapRef.current = map;
      setReady(true);

      // Recompute tile viewport after Dialog animation settles
      resizeTimer = window.setTimeout(() => {
        if (mounted && mapRef.current && mapRef.current.getContainer()) {
          try {
            mapRef.current.invalidateSize();
          } catch {
            // Ignore if dialog closed mid-transition
          }
        }
      }, 220);
    });

    return () => {
      mounted = false;
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
        resizeTimer = null;
      }
      markerRef.current = null;
      circleRef.current = null;
      if (mapRef.current) {
        try {
          mapRef.current.stop();
          mapRef.current.remove();
        } catch {
          // Ignore teardown race during dialog close
        }
        mapRef.current = null;
      }
      setReady(false);
    };
    // Init once per dialog mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync pin & radius whenever coordinates or radius change
  React.useEffect(() => {
    if (!ready || !mapRef.current) return;
    if (hasCoord) {
      placePin(parsedLat!, parsedLng!, parsedRadius, false);
    } else {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
    }
  }, [ready, hasCoord, parsedLat, parsedLng, parsedRadius, placePin]);

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      toast.info("Ketik minimal 2 karakter nama lokasi atau alamat.");
      return;
    }
    setSearching(true);
    setResults([]);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        results?: GeoSearchResult[];
      };
      if (!res.ok || !json.ok) {
        toast.error(json.message ?? "Pencarian lokasi gagal.");
        return;
      }
      const list = json.results ?? [];
      setResults(list);
      if (list.length === 0) {
        toast.info("Lokasi tidak ditemukan. Coba kata kunci kota/jalan atau klik langsung pada peta.");
      }
    } catch {
      toast.error("Gagal menghubungi layanan pencarian peta.");
    } finally {
      setSearching(false);
    }
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Browser ini tidak mendukung deteksi GPS.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const rLat = Number(pos.coords.latitude.toFixed(6));
        const rLng = Number(pos.coords.longitude.toFixed(6));
        onPick(rLat, rLng);
        placePin(rLat, rLng, parsedRadius, true);
        setLocating(false);
        toast.success("Titik lokasi GPS berhasil diterapkan.");
      },
      () => {
        setLocating(false);
        toast.error("Izin GPS ditolak atau tidak tersedia. Klik langsung pada peta untuk menentukan titik.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const selectSearchResult = (item: GeoSearchResult) => {
    const rLat = Number(item.lat.toFixed(6));
    const rLng = Number(item.lng.toFixed(6));
    onPick(rLat, rLng);
    placePin(rLat, rLng, parsedRadius, true);
    setResults([]);
    setSearchQuery(item.label.split(",")[0] ?? item.label);
  };

  return (
    <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <MapPin className="size-3.5 text-primary" aria-hidden="true" />
          <span>Peta Penentuan Lokasi Sekolah</span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2.5 text-[11px]"
          disabled={locating}
          onClick={handleUseGps}
        >
          {locating ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : (
            <Crosshair className="size-3 text-primary" aria-hidden="true" />
          )}
          Lokasi Saya (GPS)
        </Button>
      </div>

      {/* Search Address Bar */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Cari lokasi (mis. Dili, Jakarta Selatan, Jl. Sudirman)..."
            className="h-8 bg-background pl-8 text-xs"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 px-3 text-xs"
          disabled={searching}
          onClick={() => void handleSearch()}
        >
          {searching ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            "Cari"
          )}
        </Button>
      </div>

      {/* Geocode Results List */}
      {results.length > 0 && (
        <div className="max-h-32 overflow-y-auto overscroll-contain rounded-lg border border-border bg-background divide-y divide-border/60">
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => selectSearchResult(r)}
              className="flex w-full items-start gap-2 px-2.5 py-2 text-left text-[11px] transition-colors hover:bg-accent"
            >
              <MapPin className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden="true" />
              <span className="line-clamp-2 text-foreground">{r.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Leaflet Map Canvas */}
      <div className="relative h-[240px] w-full overflow-hidden rounded-lg border border-border bg-muted">
        <div
          ref={containerRef}
          className="h-full w-full [&_.leaflet-pane]:z-10 [&_.leaflet-top]:z-20 [&_.leaflet-bottom]:z-20"
          aria-label="Peta interaktif penentuan titik lokasi sekolah"
        />
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-muted/80 text-xs text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Memuat peta...
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        Klik langsung pada peta atau seret pin hijau untuk menentukan titik lokasi sekolah. Lingkaran hijau menunjukkan radius zonasi ({parsedRadius}m).
      </p>
    </div>
  );
}
