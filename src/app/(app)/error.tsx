"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AuthenticatedAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center ag-card-shadow">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-lg font-semibold text-foreground">
          Gagal Memuat Modul
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Terjadi kesalahan saat memproses halaman modul ini. Data Anda tetap
          aman. Silakan coba lagi.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">
            Kode referensi: {error.digest}
          </p>
        )}
        <div className="mt-5 flex items-center justify-center gap-2">
          <Button type="button" size="sm" onClick={reset} className="gap-1.5">
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Muat Ulang Modul
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/profile">Ke Profil</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
