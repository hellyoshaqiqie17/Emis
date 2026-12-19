import type { Metadata } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import {
  getAppThemeSetting,
  getCustomTranslationOverrides,
  getLocaleFromCookie,
} from "@/lib/phase7-queries";
import type { LocaleCode, TranslationDict } from "@/lib/phase7-helpers";
import { getFoundationInfo } from "@/lib/site-data";
import { GlobalTranslationObserver } from "@/components/global-translation-observer";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "optional",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "optional",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "optional",
});

export async function generateMetadata(): Promise<Metadata> {
  const f = await getFoundationInfo();
  return {
    title: {
      default: `${f.shortName} - ${f.systemName}`,
      template: `%s | ${f.shortName}`,
    },
    description:
      f.tagline ||
      "Sistem pengelolaan akademik, presensi, dan keuangan sekolah untuk seluruh unit yayasan.",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let activeLocale: LocaleCode = "id";
  let defaultTheme: "system" | "light" | "dark" = "system";
  let customTranslations: TranslationDict = {};
  try {
    const [locale, themeSetting, overrides] = await Promise.all([
      getLocaleFromCookie(),
      getAppThemeSetting(),
      getCustomTranslationOverrides(),
    ]);
    activeLocale = locale;
    customTranslations = overrides;
    const rawMode = (themeSetting.defaultMode ?? "SYSTEM").toLowerCase();
    if (rawMode === "light" || rawMode === "dark" || rawMode === "system") {
      defaultTheme = rawMode;
    }
  } catch {
    // Fallback safely during static prerender or pre-migration error routes
  }

  return (
    <html lang={activeLocale} suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jakarta.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme={defaultTheme}
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider delayDuration={150}>
            <GlobalTranslationObserver
              translations={customTranslations}
              activeLocale={activeLocale}
            />
            {children}
            <Toaster richColors position="top-right" />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
