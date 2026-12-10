"use client";

import * as React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body className="flex min-h-screen items-center justify-center bg-neutral-50 p-6 font-sans text-neutral-900">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Gangguan Layanan Sistem</h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-600">
            Sistem mengalami kendala tak terduga. Silakan coba muat ulang
            halaman ini.
          </p>
          {error.digest && (
            <p className="mt-2 font-mono text-[11px] text-neutral-500">
              Kode referensi: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex h-9 items-center justify-center rounded-lg bg-emerald-700 px-4 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Muat Ulang
          </button>
        </div>
      </body>
    </html>
  );
}
