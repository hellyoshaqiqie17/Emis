"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { resolveGlobalLabelTranslation } from "@/lib/i18n-dictionary";
import type { LocaleCode, TranslationDict } from "@/lib/phase7-helpers";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
  "SVG",
]);

type TrackedRecord = {
  orig: string;
  applied: string;
};

function shouldSkipElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute("data-no-translate") === "true") return true;
    if (cur.getAttribute("contenteditable") === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

/**
 * Automatically translates matching UI labels, Dashboard cards, headings,
 * buttons, table headers, dynamic greetings/dates/counters, and form labels/placeholders
 * across the entire app whenever the user switches language via the topbar switcher.
 *
 * Tracks `{ orig, applied }` per Text node so React in-place text updates
 * (e.g. counters or language badges) are NEVER clobbered back to stale cached strings.
 */
export function GlobalTranslationObserver({
  translations,
  activeLocale,
}: {
  translations: TranslationDict;
  activeLocale: LocaleCode;
}) {
  const pathname = usePathname();
  const trackedTextRef = React.useRef(new WeakMap<Text, TrackedRecord>());
  const trackedPlaceholderRef = React.useRef(
    new WeakMap<HTMLElement, TrackedRecord>(),
  );

  // Build custom DB override lookup map (skip builtin.* keys here because
  // resolveGlobalLabelTranslation checks DB overrides first, then built-in dictionary)
  const dbLabelLookup = React.useMemo(() => {
    const map = new Map<string, string>();
    if (activeLocale === "id") return map;
    for (const [key, entry] of Object.entries(translations)) {
      if (key.startsWith("builtin.")) continue;
      const src = entry.id.trim().toLowerCase();
      if (!src) continue;
      const target = entry[activeLocale];
      if (target && target.trim().length > 0) {
        map.set(src, target);
      }
    }
    return map;
  }, [translations, activeLocale]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;

    const trackedText = trackedTextRef.current;
    const trackedPh = trackedPlaceholderRef.current;
    let applying = false;
    let rafId: number | null = null;

    const applyTranslations = () => {
      if (applying) return;
      applying = true;
      try {
        const walker = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
        );
        let node = walker.nextNode() as Text | null;
        while (node) {
          const parent = node.parentElement;
          if (parent && !shouldSkipElement(parent)) {
            const currentVal = node.nodeValue ?? "";
            const prev = trackedText.get(node);

            if (activeLocale === "id") {
              // Restore only nodes that we previously translated and React hasn't changed
              if (prev) {
                if (currentVal === prev.applied) {
                  node.nodeValue = prev.orig;
                }
                trackedText.delete(node);
              }
            } else {
              // If React mutated this Text node since our last write, treat currentVal as the new source
              const origVal =
                prev && currentVal === prev.applied ? prev.orig : currentVal;
              const origTrimmed = origVal.trim();

              if (origTrimmed.length > 0 && origTrimmed.length <= 240) {
                const translated = resolveGlobalLabelTranslation(
                  origTrimmed,
                  activeLocale,
                  dbLabelLookup,
                );
                if (translated && translated !== origTrimmed) {
                  const nextVal = origVal.replace(origTrimmed, translated);
                  if (currentVal !== nextVal) {
                    node.nodeValue = nextVal;
                  }
                  trackedText.set(node, { orig: origVal, applied: nextVal });
                } else if (prev && currentVal === prev.applied) {
                  node.nodeValue = prev.orig;
                  trackedText.delete(node);
                }
              }
            }
          }
          node = walker.nextNode() as Text | null;
        }

        const inputs = document.body.querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement
        >("input[placeholder], textarea[placeholder]");
        inputs.forEach((el) => {
          if (shouldSkipElement(el)) return;
          const curPh = el.getAttribute("placeholder") ?? "";
          const prev = trackedPh.get(el);

          if (activeLocale === "id") {
            if (prev) {
              if (curPh === prev.applied) {
                el.setAttribute("placeholder", prev.orig);
              }
              trackedPh.delete(el);
            }
            return;
          }

          const origPh = prev && curPh === prev.applied ? prev.orig : curPh;
          const origTrimmed = origPh.trim();
          if (!origTrimmed) return;

          const translated = resolveGlobalLabelTranslation(
            origTrimmed,
            activeLocale,
            dbLabelLookup,
          );
          if (translated && translated !== origTrimmed) {
            if (curPh !== translated) {
              el.setAttribute("placeholder", translated);
            }
            trackedPh.set(el, { orig: origPh, applied: translated });
          } else if (prev && curPh === prev.applied) {
            el.setAttribute("placeholder", prev.orig);
            trackedPh.delete(el);
          }
        });
      } finally {
        applying = false;
      }
    };

    applyTranslations();

    const observer = new MutationObserver(() => {
      if (applying || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyTranslations();
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [dbLabelLookup, activeLocale, pathname]);

  return null;
}
