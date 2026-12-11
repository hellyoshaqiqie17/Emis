"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Globe } from "lucide-react";
import { toast } from "sonner";
import { setUserLocaleAction } from "@/actions/system-admin";
import { SUPPORTED_LOCALES, type LocaleCode } from "@/lib/phase7-helpers";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function LanguageSwitcher({
  activeLocale,
}: {
  activeLocale: LocaleCode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [displayLocale, setDisplayLocale] = React.useState<LocaleCode>(activeLocale);

  React.useEffect(() => {
    setDisplayLocale(activeLocale);
  }, [activeLocale]);

  const current =
    SUPPORTED_LOCALES.find((l) => l.code === displayLocale) ?? SUPPORTED_LOCALES[0];

  const onSelectLocale = (code: LocaleCode) => {
    if (code === displayLocale) return;
    setDisplayLocale(code);
    startTransition(async () => {
      const res = await setUserLocaleAction(code);
      if (!res.ok) {
        setDisplayLocale(activeLocale);
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={isPending}
          aria-label={`Pilih bahasa antarmuka (${current.label})`}
          className="inline-flex h-9 max-md:h-11 shrink-0 items-center gap-1 rounded-xl border border-border/80 bg-card px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Globe className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span
            data-no-translate="true"
            className="font-mono text-[11px]"
          >
            {current.short}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 rounded-xl">
        <DropdownMenuLabel className="text-xs">Bahasa Antarmuka</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {SUPPORTED_LOCALES.map((loc) => (
          <DropdownMenuItem
            key={loc.code}
            onSelect={() => onSelectLocale(loc.code)}
            className="flex items-center justify-between text-xs"
          >
            <span data-no-translate="true">
              <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">
                {loc.short}
              </span>
              {loc.label}
            </span>
            {loc.code === displayLocale && (
              <Check className="size-3.5 text-primary" aria-hidden="true" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
