"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronsUpDown, Globe, Lock } from "lucide-react";
import { switchSchoolScopeAction } from "@/actions/auth";
import type { School } from "@/db/schema";
import { isGlobalRole, type Role } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function SchoolSwitcher({
  role,
  schools,
  activeSchoolId,
  assignedSchoolId,
}: {
  role: Role;
  schools: Pick<School, "id" | "name" | "level">[];
  activeSchoolId: number | null;
  assignedSchoolId: number | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const global = isGlobalRole(role);

  const currentSchool = schools.find(
    (s) => s.id === (global ? activeSchoolId : assignedSchoolId),
  );

  if (!global) {
    return (
      <div
        title="Akses terkunci pada unit lembaga Anda"
        aria-label={`Unit lembaga: ${currentSchool ? currentSchool.name : "Unit Belum Diatur"}`}
        className="inline-flex h-9 max-md:h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border/80 bg-muted/50 px-2.5 text-xs font-medium text-foreground"
      >
        <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="hidden max-w-[140px] truncate sm:inline sm:max-w-[150px]">
          {currentSchool ? currentSchool.name : "Unit Belum Diatur"}
        </span>
      </div>
    );
  }

  const handleSelect = (scope: string) => {
    startTransition(async () => {
      await switchSchoolScopeAction(scope);
      router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending}
          aria-label="Pilih cakupan lembaga"
          className="h-9 max-md:h-11 gap-1.5 rounded-xl border-border/80 bg-card px-2.5 text-xs font-medium"
        >
          {currentSchool ? (
            <Building2 className="size-3.5 text-primary" aria-hidden="true" />
          ) : (
            <Globe className="size-3.5 text-primary" aria-hidden="true" />
          )}
          <span className="hidden max-w-[150px] truncate sm:inline">
            {currentSchool
              ? `${currentSchool.name} (${currentSchool.level})`
              : "Semua Lembaga"}
          </span>
          <ChevronsUpDown
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          Filter Cakupan Unit
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => handleSelect("all")}
          className="justify-between text-xs"
        >
          <span className="flex items-center gap-2 font-medium">
            <Globe className="size-3.5 text-primary" aria-hidden="true" />
            Semua Lembaga (Yayasan)
          </span>
          {activeSchoolId === null && (
            <span className="size-1.5 rounded-full bg-primary" />
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {schools.map((s) => (
          <DropdownMenuItem
            key={s.id}
            onSelect={() => handleSelect(String(s.id))}
            className="justify-between text-xs"
          >
            <span className="flex items-center gap-2">
              <Building2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{s.name}</span>
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {s.level}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
