import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Bespoke minimalist school crest: architectural scholarly gable above an open book.
 */
export function BrandMark({
  href = "/",
  compact = false,
  hideSubtitleOnMobile = false,
  className,
  title = "Smart Cendekia",
  subtitle = "Sistem Manajemen Sekolah",
  variant = "emerald",
}: {
  href?: string;
  compact?: boolean;
  hideSubtitleOnMobile?: boolean;
  className?: string;
  title?: string;
  subtitle?: string;
  variant?: "default" | "emerald";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-2.5 text-foreground transition-opacity hover:opacity-90",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-xl shadow-xs",
          variant === "default"
            ? "bg-primary text-primary-foreground"
            : "bg-[#047857] text-white dark:bg-[#10B981] dark:text-[#052E16]",
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {/* Architectural scholarly pediment / school roof */}
          <path d="M3.5 9.5L12 4.2l8.5 5.3" />
          {/* Open book leaves */}
          <path d="M5 11.5v6.2c2.2-1 4.6-.9 7 .6 2.4-1.5 4.8-1.6 7-.6v-6.2" />
          <path d="M12 10.2v8.1" />
          {/* Subtle inner leaf crease */}
          <path d="M7.6 13.7c1.4-.3 2.9 0 4.4.8" />
          <path d="M16.4 13.7c-1.4-.3-2.9 0-4.4.8" />
        </svg>
      </span>
      {!compact && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate whitespace-nowrap font-display text-sm font-semibold tracking-tight text-foreground">
            {title}
          </span>
          <span
            className={cn(
              "truncate whitespace-nowrap text-[11px] font-medium text-muted-foreground",
              hideSubtitleOnMobile && "hidden sm:block",
            )}
          >
            {subtitle}
          </span>
        </span>
      )}
    </Link>
  );
}
