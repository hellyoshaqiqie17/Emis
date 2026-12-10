"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  FolderTree,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import {
  buildPathActionMap,
  serializePathActionMap,
  summarizePermissionActions,
  type PermissionAction,
  type PermissionGroupOption,
  type PermissionSectionOption,
} from "@/lib/nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

const INDETERMINATE_CHECKBOX_CLASS =
  "data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary/20 data-[state=indeterminate]:text-primary";

const ACTION_META: Array<{
  action: PermissionAction;
  label: string;
  activeClass: string;
}> = [
  {
    action: "VIEW",
    label: "VIEW",
    activeClass:
      "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  {
    action: "UPDATE",
    label: "UPDATE",
    activeClass:
      "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  {
    action: "DELETE",
    label: "DELETE",
    activeClass:
      "border-destructive/40 bg-destructive/15 text-destructive",
  },
];

export function filterAssignablePermissionTree(
  permissionTree: PermissionSectionOption[],
  restrictedPaths: readonly string[] = [],
): PermissionSectionOption[] {
  const restrictedSet = new Set(restrictedPaths);
  return permissionTree
    .map((sec) => ({
      title: sec.title,
      groups: sec.groups
        .map((grp) => ({
          ...grp,
          children: grp.children.filter((c) => !restrictedSet.has(c.href)),
        }))
        .filter((grp) => grp.children.length > 0),
    }))
    .filter((sec) => sec.groups.length > 0);
}

export function buildGroupLabelMap(
  permissionTree: PermissionSectionOption[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const sec of permissionTree) {
    for (const grp of sec.groups) {
      for (const child of grp.children) {
        map.set(child.href, grp.label);
      }
    }
  }
  return map;
}

export function PermissionTreePicker({
  permissionTree,
  restrictedPaths = [],
  selectedPaths,
  onChange,
  maxHeightClassName = "max-h-[380px]",
}: {
  permissionTree: PermissionSectionOption[];
  restrictedPaths?: string[];
  selectedPaths: string[];
  onChange: (nextPaths: string[]) => void;
  maxHeightClassName?: string;
}) {
  const [treeQuery, setTreeQuery] = React.useState("");
  const [expandedSections, setExpandedSections] = React.useState<
    Record<string, boolean>
  >({});

  const visibleTree = React.useMemo(
    () => filterAssignablePermissionTree(permissionTree, restrictedPaths),
    [permissionTree, restrictedPaths],
  );

  const allSelectablePaths = React.useMemo(
    () =>
      visibleTree.flatMap((sec) =>
        sec.groups.flatMap((grp) => grp.children.map((c) => c.href)),
      ),
    [visibleTree],
  );

  const actionMap = React.useMemo(
    () => buildPathActionMap(selectedPaths),
    [selectedPaths],
  );

  const summary = React.useMemo(
    () => summarizePermissionActions(selectedPaths),
    [selectedPaths],
  );

  const filteredTree = React.useMemo(() => {
    const q = treeQuery.trim().toLowerCase();
    if (!q) return visibleTree;
    return visibleTree
      .map((sec) => {
        const secMatches = sec.title.toLowerCase().includes(q);
        const groups = sec.groups
          .map((grp) => {
            const grpMatches = grp.label.toLowerCase().includes(q);
            const matchingChildren =
              secMatches || grpMatches
                ? grp.children
                : grp.children.filter(
                    (c) =>
                      c.label.toLowerCase().includes(q) ||
                      c.href.toLowerCase().includes(q),
                  );
            return { ...grp, children: matchingChildren };
          })
          .filter((grp) => grp.children.length > 0);
        return { ...sec, groups };
      })
      .filter((sec) => sec.groups.length > 0);
  }, [visibleTree, treeQuery]);

  const openAllSections = React.useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const sec of visibleTree) {
      next[sec.title] = true;
    }
    setExpandedSections(next);
  }, [visibleTree]);

  const collapseAllSections = React.useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const sec of visibleTree) {
      next[sec.title] = false;
    }
    setExpandedSections(next);
  }, [visibleTree]);

  const commitMap = (nextMap: Map<string, Set<PermissionAction>>) => {
    onChange(serializePathActionMap(nextMap));
  };

  const cloneMap = () => {
    const copy = new Map<string, Set<PermissionAction>>();
    for (const [k, v] of actionMap.entries()) {
      copy.set(k, new Set(v));
    }
    return copy;
  };

  const toggleLeafAll = (href: string, nextChecked: boolean) => {
    const next = cloneMap();
    if (nextChecked) {
      next.set(href, new Set(["VIEW", "UPDATE", "DELETE"]));
    } else {
      next.delete(href);
    }
    commitMap(next);
  };

  const toggleLeafAction = (
    href: string,
    action: PermissionAction,
    nextChecked: boolean,
  ) => {
    const next = cloneMap();
    const cur = new Set(next.get(href) ?? []);
    if (nextChecked) {
      cur.add("VIEW");
      cur.add(action);
      next.set(href, cur);
    } else if (action === "VIEW") {
      // Unchecking VIEW revokes UPDATE and DELETE too
      next.delete(href);
    } else {
      cur.delete(action);
      if (cur.size === 0) next.delete(href);
      else next.set(href, cur);
    }
    commitMap(next);
  };

  const toggleGroup = (group: PermissionGroupOption, nextChecked: boolean) => {
    const next = cloneMap();
    for (const child of group.children) {
      if (nextChecked) {
        next.set(child.href, new Set(["VIEW", "UPDATE", "DELETE"]));
      } else {
        next.delete(child.href);
      }
    }
    commitMap(next);
  };

  const setGroupViewOnly = (group: PermissionGroupOption) => {
    const next = cloneMap();
    for (const child of group.children) {
      next.set(child.href, new Set(["VIEW"]));
    }
    commitMap(next);
  };

  const toggleSection = (
    section: PermissionSectionOption,
    nextChecked: boolean,
  ) => {
    const next = cloneMap();
    for (const grp of section.groups) {
      for (const child of grp.children) {
        if (nextChecked) {
          next.set(child.href, new Set(["VIEW", "UPDATE", "DELETE"]));
        } else {
          next.delete(child.href);
        }
      }
    }
    commitMap(next);
  };

  const selectAllViewOnly = () => {
    const next = new Map<string, Set<PermissionAction>>();
    for (const href of allSelectablePaths) {
      next.set(href, new Set(["VIEW"]));
    }
    commitMap(next);
  };

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/15 p-3.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <FolderTree className="size-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold">
            Checklist Menu &amp; Hak Akses (VIEW · UPDATE · DELETE)
          </span>
          <Badge variant="default" className="font-mono text-[10px]">
            {summary.modules} / {allSelectablePaths.length} modul
          </Badge>
          {summary.modules > 0 && (
            <Badge variant="outline" className="font-mono text-[10px]">
              V:{summary.view} · U:{summary.update} · D:{summary.del}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px]"
            onClick={() => onChange(allSelectablePaths)}
          >
            Pilih Semua
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px]"
            onClick={selectAllViewOnly}
          >
            Hanya VIEW
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px]"
            onClick={() => onChange([])}
          >
            Kosongkan
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={openAllSections}
          >
            Buka Semua
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={collapseAllSections}
          >
            Tutup Semua
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Cari modul atau halaman dalam matriks akses"
          placeholder="Cari nama bagian, grup (misal Jadwal & Presensi), atau URL..."
          value={treeQuery}
          onChange={(e) => setTreeQuery(e.target.value)}
          className="h-8 bg-background pl-8 text-xs"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/70 px-2.5 py-1.5 text-[11px] text-muted-foreground">
        <span>
          Centang kotak kiri untuk akses penuh (V·U·D), atau atur izin{" "}
          <strong className="text-foreground">VIEW</strong>,{" "}
          <strong className="text-foreground">UPDATE</strong>,{" "}
          <strong className="text-foreground">DELETE</strong> secara terpisah di tiap modul.
        </span>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            <Eye className="size-3" /> VIEW
          </span>
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
            <Pencil className="size-3" /> UPDATE
          </span>
          <span className="inline-flex items-center gap-1 text-destructive">
            <Trash2 className="size-3" /> DELETE
          </span>
        </div>
      </div>

      <div
        className={`${maxHeightClassName} space-y-2.5 overflow-y-auto overscroll-contain pr-1`}
      >
        {filteredTree.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Tidak ada modul yang cocok dengan pencarian Anda.
          </p>
        ) : (
          filteredTree.map((section) => {
            const sectionLeaves = section.groups.flatMap((g) =>
              g.children.map((c) => c.href),
            );
            const secSelectedCount = sectionLeaves.filter(
              (h) => (actionMap.get(h)?.size ?? 0) > 0,
            ).length;
            const secAllFull =
              sectionLeaves.length > 0 &&
              sectionLeaves.every((h) => (actionMap.get(h)?.size ?? 0) === 3);
            const secSomeSelected = secSelectedCount > 0 && !secAllFull;
            const isExpanded =
              treeQuery.trim().length > 0 ||
              (expandedSections[section.title] ?? true);

            return (
              <div
                key={section.title}
                data-section-title={section.title}
                className="rounded-lg border border-border/80 bg-card"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id={`sec-${section.title}`}
                      checked={
                        secAllFull
                          ? true
                          : secSomeSelected
                            ? "indeterminate"
                            : false
                      }
                      className={INDETERMINATE_CHECKBOX_CLASS}
                      aria-label={`Pilih semua modul di bagian ${section.title}`}
                      onCheckedChange={(checked) =>
                        toggleSection(section, checked === true)
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSections((prev) => ({
                          ...prev,
                          [section.title]: !isExpanded,
                        }))
                      }
                      className="flex items-center gap-1.5 text-left text-xs font-semibold text-foreground hover:text-primary"
                    >
                      {isExpanded ? (
                        <ChevronDown className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{section.title}</span>
                    </button>
                  </div>

                  <Badge variant="outline" className="font-mono text-[10px]">
                    {secSelectedCount}/{sectionLeaves.length}
                  </Badge>
                </div>

                {isExpanded && (
                  <div className="space-y-2.5 p-2.5">
                    {section.groups.map((group) => {
                      const grpSelectedCount = group.children.filter(
                        (c) => (actionMap.get(c.href)?.size ?? 0) > 0,
                      ).length;
                      const grpAllFull =
                        group.children.length > 0 &&
                        group.children.every(
                          (c) => (actionMap.get(c.href)?.size ?? 0) === 3,
                        );
                      const grpSomeSelected = grpSelectedCount > 0 && !grpAllFull;

                      return (
                        <div
                          key={group.key}
                          data-group-label={group.label}
                          className="rounded-lg border border-border/70 bg-muted/20 p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex cursor-pointer items-center gap-2">
                              <Checkbox
                                checked={
                                  grpAllFull
                                    ? true
                                    : grpSomeSelected
                                      ? "indeterminate"
                                      : false
                                }
                                className={INDETERMINATE_CHECKBOX_CLASS}
                                aria-label={`Pilih grup ${group.label}`}
                                onCheckedChange={(checked) =>
                                  toggleGroup(group, checked === true)
                                }
                              />
                              <span className="text-xs font-semibold text-foreground">
                                {group.label}
                              </span>
                            </label>

                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
                                onClick={() => setGroupViewOnly(group)}
                              >
                                Set VIEW
                              </Button>
                              <Badge
                                variant={grpAllFull ? "default" : "secondary"}
                                className="font-mono text-[10px]"
                              >
                                {grpSelectedCount}/{group.children.length}
                              </Badge>
                            </div>
                          </div>

                          <div className="mt-2 space-y-1.5 pl-1 sm:pl-5">
                            {group.children.map((leaf) => {
                              const leafActions = actionMap.get(leaf.href);
                              const hasView = leafActions?.has("VIEW") ?? false;
                              const hasUpdate = leafActions?.has("UPDATE") ?? false;
                              const hasDelete = leafActions?.has("DELETE") ?? false;
                              const allChecked = hasView && hasUpdate && hasDelete;
                              const someChecked =
                                (hasView || hasUpdate || hasDelete) && !allChecked;

                              return (
                                <div
                                  key={leaf.href}
                                  data-leaf-href={leaf.href}
                                  className="flex flex-col justify-between gap-2 rounded-md border border-border/50 bg-background px-2.5 py-2 transition-colors hover:border-primary/40 sm:flex-row sm:items-center"
                                >
                                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                                    <Checkbox
                                      checked={
                                        allChecked
                                          ? true
                                          : someChecked
                                            ? "indeterminate"
                                            : false
                                      }
                                      className={`mt-0.5 ${INDETERMINATE_CHECKBOX_CLASS}`}
                                      aria-label={`Pilih akses penuh ${leaf.label}`}
                                      onCheckedChange={(checked) =>
                                        toggleLeafAll(leaf.href, checked === true)
                                      }
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-[11px] font-medium text-foreground">
                                        {leaf.label}
                                      </p>
                                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                                        {leaf.href}
                                      </p>
                                    </div>
                                  </label>

                                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-6 sm:pl-0">
                                    {ACTION_META.map(({ action, label, activeClass }) => {
                                      const checked =
                                        action === "VIEW"
                                          ? hasView
                                          : action === "UPDATE"
                                            ? hasUpdate
                                            : hasDelete;
                                      return (
                                        <label
                                          key={action}
                                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition-colors select-none ${
                                            checked
                                              ? activeClass
                                              : "border-border/70 bg-muted/25 text-muted-foreground hover:border-border hover:text-foreground"
                                          }`}
                                        >
                                          <Checkbox
                                            checked={checked}
                                            className="size-3.5"
                                            aria-label={`${label} ${leaf.label}`}
                                            onCheckedChange={(c) =>
                                              toggleLeafAction(
                                                leaf.href,
                                                action,
                                                c === true,
                                              )
                                            }
                                          />
                                          <span>{label}</span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
