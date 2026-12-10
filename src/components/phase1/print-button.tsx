"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintReportButton({ label = "Cetak / Simpan PDF" }: { label?: string }) {
  return (
    <Button
      type="button"
      size="sm"
      onClick={() => window.print()}
      className="h-9 gap-1.5 rounded-lg text-xs print:hidden"
    >
      <Printer className="size-3.5" aria-hidden="true" />
      {label}
    </Button>
  );
}
