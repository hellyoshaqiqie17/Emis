"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useInViewOnce<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const ref = React.useRef<T | null>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      observer.disconnect();
      document.removeEventListener("scroll", checkPosition, true);
      window.removeEventListener("resize", checkPosition);
    };

    const reveal = () => {
      cleanup();
      setVisible(true);
    };

    const checkPosition = () => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + 40) {
        reveal();
        return true;
      }
      return false;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) =>
              entry.isIntersecting ||
              entry.boundingClientRect.top < window.innerHeight + 40,
          )
        ) {
          reveal();
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px 40px 0px" },
    );

    if (checkPosition()) return cleanup;

    observer.observe(el);
    document.addEventListener("scroll", checkPosition, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", checkPosition, { passive: true });
    return cleanup;
  }, [visible]);

  return [ref, visible];
}

/**
 * Kobra-inspired surface container with 1px hairline border and subtle dark-mode
 * top-edge inner catchlight.
 */
export function KobraCard({
  className,
  interactive = false,
  ...props
}: React.ComponentProps<"div"> & { interactive?: boolean }) {
  return (
    <div
      data-slot="kobra-card"
      className={cn(
        "rounded-2xl kobra-card text-card-foreground",
        interactive &&
          "transition-[border-color,box-shadow] duration-200 hover:border-foreground/20 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Calm entrance wrapper bounded under 210ms stagger; automatically disabled under
 * prefers-reduced-motion: reduce.
 */
export function KobraReveal({
  index = 0,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const delayMs = Math.min(Math.max(index, 0) * 35, 210);
  return (
    <div
      className={cn("kobra-reveal", className)}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
}

/**
 * Scroll-triggered entrance wrapper using IntersectionObserver and GPU opacity/transform.
 */
export function KobraScrollReveal({
  children,
  delayMs = 0,
  className,
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [state, setState] = React.useState<"pending" | "false" | "true">("pending");
  const cappedDelay = Math.min(Math.max(delayMs, 0), 180);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      prefersReducedMotion() ||
      typeof IntersectionObserver === "undefined" ||
      el.getBoundingClientRect().top < window.innerHeight * 0.98
    ) {
      setState("true");
      return;
    }

    setState("false");

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      observer.disconnect();
      document.removeEventListener("scroll", check, true);
      window.removeEventListener("resize", check);
    };

    const reveal = () => {
      cleanup();
      setState("true");
    };

    const check = () => {
      if (el.getBoundingClientRect().top < window.innerHeight + 40) {
        reveal();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) =>
              entry.isIntersecting ||
              entry.boundingClientRect.top < window.innerHeight + 40,
          )
        ) {
          reveal();
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px 40px 0px" },
    );

    observer.observe(el);
    document.addEventListener("scroll", check, { capture: true, passive: true });
    window.addEventListener("resize", check, { passive: true });
    return cleanup;
  }, []);

  return (
    <div
      ref={ref}
      data-visible={state}
      className={cn("kobra-scroll-item", className)}
      style={
        cappedDelay > 0 ? { transitionDelay: `${cappedDelay}ms` } : undefined
      }
    >
      {children}
    </div>
  );
}

/**
 * Top viewport scroll indicator bar for public editorial pages.
 */
export function ScrollProgressBar() {
  const [progress, setProgress] = React.useState(0);

  React.useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio = maxScroll > 0 ? window.scrollY / maxScroll : 0;
      setProgress(Math.max(0, Math.min(1, ratio)));
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-[2.5px] origin-left bg-primary motion-reduce:hidden"
      style={{ transform: `scaleX(${progress})` }}
    />
  );
}

function parseCountParts(value: string): {
  prefix: string;
  target: number;
  suffix: string;
  grouped: boolean;
} | null {
  const m = value.match(/^([^0-9-]*)([0-9][0-9.]*)(.*)$/);
  if (!m) return null;
  const prefix = m[1];
  const raw = m[2];
  const suffix = m[3];
  const digitsOnly = raw.replaceAll(".", "");
  if (!/^\d+$/.test(digitsOnly)) return null;
  const target = Number.parseInt(digitsOnly, 10);
  if (!Number.isFinite(target)) return null;
  return {
    prefix,
    target,
    suffix,
    grouped: raw.includes(".") || target >= 1000,
  };
}

/**
 * Smooth cubic ease-out number counter triggered on viewport entry.
 */
export function KobraCountUp({
  value,
  durationMs = 520,
}: {
  value: string;
  durationMs?: number;
}) {
  const [ref, inView] = useInViewOnce<HTMLSpanElement>();
  const [display, setDisplay] = React.useState(value);

  React.useEffect(() => {
    const parsed = parseCountParts(value);
    if (!parsed || parsed.target <= 0 || !inView || prefersReducedMotion()) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const { prefix, target, suffix, grouped } = parsed;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(target * eased);
      const formatted = grouped
        ? new Intl.NumberFormat("id-ID").format(current)
        : String(current);
      setDisplay(`${prefix}${formatted}${suffix}`);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, durationMs, inView]);

  return <span ref={ref}>{display}</span>;
}

export function KobraTabPanel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("kobra-tab-panel", className)}>{children}</div>;
}

export type KobraTabItem<T extends string> = {
  id: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
};

/**
 * Kobra measured sliding-pill tabs with full keyboard navigation (ArrowLeft/Right, Home/End)
 * and active-only icon emphasis.
 */
export function KobraSlidingTabs<T extends string>({
  items,
  value,
  onValueChange,
  ariaLabel,
  size = "sm",
  className,
}: {
  items: KobraTabItem<T>[];
  value: T;
  onValueChange: (id: T) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = React.useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  const measure = React.useCallback(() => {
    const listEl = listRef.current;
    const activeEl = tabRefs.current[value];
    if (!listEl || !activeEl) return;
    setPill({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [value]);

  React.useEffect(() => {
    measure();
    const listEl = listRef.current;
    if (!listEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [measure, items.length]);

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (items.length === 0) return;
    let nextIndex = -1;
    if (e.key === "ArrowRight") nextIndex = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft")
      nextIndex = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = items.length - 1;
    if (nextIndex >= 0) {
      e.preventDefault();
      const target = items[nextIndex];
      onValueChange(target.id);
      tabRefs.current[target.id]?.focus();
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex max-w-full flex-nowrap items-center overflow-x-auto rounded-xl border border-border/80 bg-muted/70 p-1",
        className,
      )}
    >
      {pill.ready && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-card shadow-xs ring-1 ring-border/70 transition-[transform,width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            width: `${pill.width}px`,
            transform: `translateX(${pill.left}px)`,
          }}
        />
      )}
      {items.map((item, idx) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              "relative z-10 inline-flex items-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none",
              size === "sm"
                ? "min-h-8 px-2.5 py-1 text-xs"
                : "min-h-9 px-3 py-1.5 text-[13px]",
              selected
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {selected && item.icon && (
              <span className="inline-flex shrink-0 text-primary" aria-hidden="true">
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span
                className={cn(
                  "rounded-md px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums",
                  selected
                    ? "bg-muted text-foreground"
                    : "bg-background/70 text-muted-foreground",
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export type DonutSegment = {
  id: string;
  label: string;
  value: number;
  colorClass: string;
};

/**
 * Lightweight accessible SVG donut ring with smooth stroke draw-in on viewport entry.
 */
export function KobraDonutChart({
  size = 148,
  strokeWidth = 15,
  centerValue,
  centerLabel,
  segments,
  ariaLabel,
}: {
  size?: number;
  strokeWidth?: number;
  centerValue: string;
  centerLabel: string;
  segments: DonutSegment[];
  ariaLabel: string;
}) {
  const [ref, inView] = useInViewOnce<HTMLDivElement>();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);

  let cumulativeFraction = 0;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const fraction = total > 0 ? s.value / total : 0;
      const dashLength = inView ? fraction * circumference : 0;
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        ...s,
        dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
        dashOffset,
      };
    });

  return (
    <div
      ref={ref}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={ariaLabel}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted"
        />
        {arcs.map((arc) => (
          <circle
            key={arc.id}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeDasharray={arc.dashArray}
            strokeDashoffset={arc.dashOffset}
            strokeLinecap={arcs.length === 1 ? "round" : "butt"}
            className={cn(
              "transition-[stroke-dasharray,stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              arc.colorClass,
            )}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-xl font-semibold tracking-tight tabular-nums text-foreground">
          {centerValue}
        </span>
        <span className="text-[11px] font-medium text-muted-foreground">
          {centerLabel}
        </span>
      </div>
    </div>
  );
}

const BAR_TONES: Record<
  "emerald" | "sky" | "violet" | "amber" | "slate",
  string
> = {
  emerald: "bg-[#047857] dark:bg-[#10B981]",
  sky: "bg-[#0369A1] dark:bg-[#38BDF8]",
  violet: "bg-[#6D28D9] dark:bg-[#A78BFA]",
  amber: "bg-[#B45309] dark:bg-[#FBBF24]",
  slate: "bg-[#525866] dark:bg-[#71717A]",
};

export function KobraProgressBar({
  percent,
  tone = "emerald",
  label,
  className,
}: {
  percent: number;
  tone?: "emerald" | "sky" | "violet" | "amber" | "slate";
  label?: string;
  className?: string;
}) {
  const [ref, inView] = useInViewOnce<HTMLDivElement>();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const widthPct = inView ? clamped : 0;

  return (
    <div
      ref={ref}
      role="progressbar"
      aria-label={label ?? "Persentase progres"}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "h-2 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          BAR_TONES[tone],
        )}
        style={{ width: `${widthPct}%` }}
      />
    </div>
  );
}
