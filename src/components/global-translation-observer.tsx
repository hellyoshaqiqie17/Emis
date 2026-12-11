"use client";

import * as React from "react";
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
 * buttons, table headers, and form labels/placeholders across the entire app
 * whenever the user switches language via the topbar locale switcher.
 */
export function GlobalTranslationObserver({
  translations,
  activeLocale,
}: {
  translations: TranslationDict;
  activeLocale: LocaleCode;
}) {
  const originalTextMapRef = React.useRef(new WeakMap<Text, string>());
  const originalPlaceholderMapRef = React.useRef(
    new WeakMap<HTMLElement, string>(),
  );

  const labelLookup = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of Object.values(translations)) {
      const src = entry.id.trim().toLowerCase();
      if (!src) continue;
      const target = entry[activeLocale] || entry.id;
      if (target && target !== entry.id) {
        map.set(src, target);
      }
    }
    return map;
  }, [translations, activeLocale]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;

    const origTextMap = originalTextMapRef.current;
    const origPhMap = originalPlaceholderMapRef.current;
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
            const trimmed = currentVal.trim();
            if (trimmed.length > 0 && trimmed.length <= 200) {
              if (!origTextMap.has(node)) {
                origTextMap.set(node, currentVal);
              }
              const origVal = origTextMap.get(node) ?? currentVal;
              const origTrimmed = origVal.trim();
              const translated =
                activeLocale === "id"
                  ? undefined
                  : labelLookup.get(origTrimmed.toLowerCase());
              const nextVal = translated
                ? origVal.replace(origTrimmed, translated)
                : origVal;
              if (currentVal !== nextVal) {
                node.nodeValue = nextVal;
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
          if (!curPh.trim()) return;
          if (!origPhMap.has(el)) {
            origPhMap.set(el, curPh);
          }
          const origPh = origPhMap.get(el) ?? curPh;
          const translated =
            activeLocale === "id"
              ? undefined
              : labelLookup.get(origPh.trim().toLowerCase());
          const nextPh = translated ?? origPh;
          if (curPh !== nextPh) {
            el.setAttribute("placeholder", nextPh);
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
  }, [labelLookup, activeLocale]);

  return null;
}
