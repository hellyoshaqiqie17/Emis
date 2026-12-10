"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft, Search } from "lucide-react";
import type { NavSection } from "@/lib/nav";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type CommandDestination = {
  href: string;
  label: string;
  group: string;
  section: string;
  phase: number;
  keywords: string;
};

const ROUTE_SYNONYMS: Record<string, string> = {
  "/dashboard": "overview beranda home eksekutif yayasan",
  "/keuangan/pembayaran": "kasir pembayaran loket tunai qris struk kwitansi spp",
  "/keuangan/tagihan/buat": "spp tagihan invoice billing generate",
  "/keuangan/verifikasi-online": "transfer bukti bayar online approval",
  "/keuangan/pos-biaya": "tarif komponen biaya coa",
  "/keuangan/smart-tarif": "beasiswa diskon subsidi tarif cerdas",
  "/pesantren/tabungan": "tabungan siswa simpanan tarik setor",
  "/master/siswa": "murid peserta didik siswa nis nisn",
  "/master/guru": "ptk pegawai staf pengajar ustadz",
  "/master/kelas": "rombel kelas wali",
  "/akademik/absensi/qr": "absensi siswa qr qrcode rfid tap kartu manual presensi 10 detik guru",
  "/akademik/absensi/input": "presensi kehadiran manual",
  "/area-siswa/absensi-qr": "qr presensi saya siswa kamera hp mobile",
  "/kiosk": "rfid tap kartu gerbang scan",
  "/broadcast": "whatsapp wa pesan pengumuman siaran",
};

export function CommandSearch({
  sections,
  open,
  onOpenChange,
}: {
  sections: NavSection[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const items = React.useMemo(() => {
    const flat: CommandDestination[] = [];
    const seen = new Set<string>();
    for (const sec of sections) {
      for (const item of sec.items) {
        if (item.href && !seen.has(item.href)) {
          seen.add(item.href);
          flat.push({
            href: item.href,
            label: item.label,
            group: sec.title,
            section: sec.title,
            phase: item.phase ?? 0,
            keywords: ROUTE_SYNONYMS[item.href] ?? "",
          });
        }
        for (const child of item.children ?? []) {
          if (!seen.has(child.href)) {
            seen.add(child.href);
            flat.push({
              href: child.href,
              label: child.label,
              group: item.label,
              section: sec.title,
              phase: child.phase,
              keywords: ROUTE_SYNONYMS[child.href] ?? "",
            });
          }
        }
      }
    }
    return flat;
  }, [sections]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q) ||
          item.section.toLowerCase().includes(q) ||
          item.href.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [items, query]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  React.useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[activeIndex] ?? filtered[0];
      if (target) go(target.href);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={true}
        className="admin-theme top-[18%] translate-y-0 gap-0 overflow-hidden rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-xl sm:max-w-lg"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Cari Modul dan Halaman</DialogTitle>
          <DialogDescription>
            Gunakan kolom pencarian atau tombol panah untuk berpindah cepat antar modul.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2.5 border-b border-border/80 px-4 py-3">
          <Search
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="cmd-search-input" className="sr-only">
            Cari modul atau rute
          </label>
          <Input
            ref={inputRef}
            id="cmd-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Cari modul, siswa, kasir, jadwal, laporan..."
            className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
          />
        </div>

        <div className="max-h-[340px] overflow-y-auto overscroll-contain p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              Tidak ada menu yang cocok dengan &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul role="listbox" aria-label="Hasil navigasi cepat" className="space-y-0.5">
              {filtered.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <li key={item.href}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => go(item.href)}
                      className={cn(
                        "flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        selected
                          ? "bg-[#E6F7F0] text-[#065F46] dark:bg-white/10 dark:text-foreground"
                          : "text-foreground hover:bg-muted/70",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.label}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {item.group} · <span className="font-mono">{item.href}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.phase > 2 && (
                          <span className="rounded-md border border-border/80 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            F{item.phase}
                          </span>
                        )}
                        <ArrowRight
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border/80 bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>Gunakan panah atas/bawah untuk memilih</span>
          <span className="inline-flex items-center gap-1 font-mono">
            <CornerDownLeft className="size-3" aria-hidden="true" /> Enter · Esc Tutup
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
