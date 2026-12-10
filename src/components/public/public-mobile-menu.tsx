"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export type PublicNavItem = {
  label: string;
  href: string;
};

/**
 * Accessible mobile navigation drawer for public portal routes on viewports < 768px.
 */
export function PublicMobileMenu({
  items,
  isLoggedIn,
  homeHref = "/dashboard",
  foundationName = "Smart Cendekia",
}: {
  items: PublicNavItem[];
  isLoggedIn: boolean;
  homeHref?: string;
  foundationName?: string;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Buka menu navigasi"
          className="size-10 shrink-0 rounded-xl border-border/80 bg-card md:hidden"
        >
          <Menu className="size-4" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-72 border-border/80 bg-card p-0">
        <SheetHeader className="border-b border-border/70 px-5 py-4 text-left">
          <SheetTitle className="font-display text-sm font-semibold text-foreground">
            {foundationName}
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="Menu navigasi mobile" className="flex flex-col gap-1 p-3">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-border/70 p-4">
          {isLoggedIn ? (
            <Button asChild className="h-11 w-full gap-2 rounded-xl text-sm">
              <Link href={homeHref} onClick={() => setOpen(false)}>
                Buka Portal
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <div className="flex flex-col gap-2">
              <Button
                asChild
                variant="outline"
                className="h-11 w-full rounded-xl text-sm"
              >
                <Link href="/spmb" onClick={() => setOpen(false)}>
                  Daftar SPMB
                </Link>
              </Button>
              <Button asChild className="h-11 w-full gap-2 rounded-xl text-sm">
                <Link href="/login" prefetch={false} onClick={() => setOpen(false)}>
                  Masuk Portal
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
