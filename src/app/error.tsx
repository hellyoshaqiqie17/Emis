"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center ag-card-shadow">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-lg font-semibold text-foreground">
          Terjadi Gangguan Sementara
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Halaman tidak dapat dimuat saat ini. Silakan muat ulang atau kembali ke
          beranda.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">
            Kode referensi: {error.digest}
          </p>
        )}
        <div className="mt-5 flex items-center justify-center gap-2">
          <Button type="button" size="sm" onClick={reset} className="gap-1.5">
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Coba Lagi
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/">Ke Beranda</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
