"use client";

import * as React from "react";
import { useActionState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Loader2,
  Lock,
  User,
  Users,
} from "lucide-react";
import { loginAction, type LoginState } from "@/actions/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type DemoAccountOption = {
  username: string;
  label: string;
  unitTag: string;
  role?: string;
  nis?: string | null;
};

export function LoginForm({
  nextPath,
  demoAccounts = [],
}: {
  nextPath?: string;
  demoAccounts?: DemoAccountOption[];
}) {
  const [state, formAction, isPending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );
  const [loginMode, setLoginMode] = React.useState<"staff" | "student">("staff");
  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const isStudentMode = loginMode === "student";

  const switchMode = (mode: "staff" | "student") => {
    setLoginMode(mode);
    setIdentifier("");
    setPassword("");
    setShowPassword(false);
  };

  const fillDemo = (acc: DemoAccountOption) => {
    if (acc.role === "SISWA") {
      setLoginMode("student");
      setIdentifier(acc.nis || acc.username);
    } else {
      setLoginMode("staff");
      setIdentifier(acc.username);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher: Staff & Umum vs Portal Siswa (NIS + Nama Wali) */}
      <div
        role="tablist"
        aria-label="Jenis akun masuk"
        className="grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-muted/50 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!isStudentMode}
          onClick={() => switchMode("staff")}
          className={cn(
            "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all",
            !isStudentMode
              ? "bg-card font-semibold text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Users className="size-3.5" aria-hidden="true" />
          Staff &amp; Umum
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isStudentMode}
          onClick={() => switchMode("student")}
          className={cn(
            "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all",
            isStudentMode
              ? "bg-card font-semibold text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <GraduationCap className="size-3.5 text-primary" aria-hidden="true" />
          Portal Siswa (NIS)
        </button>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="loginMode" value={loginMode} />
        {nextPath && <input type="hidden" name="next" value={nextPath} />}

        {state.error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{state.error}</span>
          </div>
        )}

        {isStudentMode ? (
          <div className="rounded-xl border border-primary/20 bg-accent/60 px-3.5 py-2.5 text-xs leading-relaxed text-accent-foreground">
            Khusus <strong>Siswa Aktif</strong>: masuk menggunakan{" "}
            <strong>NIS</strong> (atau username siswa) dan{" "}
            <strong>Nama Wali / Kata Sandi</strong>.
          </div>
        ) : (
          <div className="rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            Khusus <strong>Staf, Guru, Pimpinan, PPDB, &amp; Orang Tua</strong>.
            Akun siswa silakan masuk lewat tab <strong>Portal Siswa (NIS)</strong>.
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="identifier" className="text-xs font-medium">
            {isStudentMode ? "NIS atau Username Siswa" : "Username atau Email"}
          </Label>
          <div className="relative">
            {isStudentMode ? (
              <IdCard
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            ) : (
              <User
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <Input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              required
              placeholder={
                isStudentMode
                  ? "Contoh: 20260101 atau siswa.sma1"
                  : "Contoh: superadmin atau nama@sekolah.sch.id"
              }
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="h-11 pl-9 text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-xs font-medium">
            {isStudentMode
              ? "Nama Orang Tua / Wali atau Kata Sandi"
              : "Kata Sandi"}
          </Label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder={
                isStudentMode
                  ? "Masukkan nama wali sesuai Buku Induk atau sandi"
                  : "Masukkan kata sandi akun"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 pr-11 pl-9 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="h-11 w-full gap-2 rounded-xl text-sm font-medium"
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Memverifikasi...
            </>
          ) : isStudentMode ? (
            "Masuk Portal Siswa"
          ) : (
            "Masuk ke Portal"
          )}
        </Button>
      </form>

      {/* Quick Demo Fill loaded directly from active school accounts (dev only) */}
      {demoAccounts.length > 0 && (
        <div className="border-t border-border/70 pt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="font-medium">Akun Uji Coba</span>
            <span className="font-mono">Klik untuk isi</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {demoAccounts.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => fillDemo(acc)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/40 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5"
              >
                <span>{acc.label}</span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {acc.unitTag}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
