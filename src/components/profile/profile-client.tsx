"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Save, UserCircle } from "lucide-react";
import { toast } from "sonner";
import {
  changePasswordAction,
  updateProfileAction,
} from "@/actions/profile";
import { roleDisplayName } from "@/lib/nav";
import type { CurrentUser } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileClient({
  user,
  schoolName,
}: {
  user: CurrentUser;
  schoolName: string | null;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(user.name);
  const [email, setEmail] = React.useState(user.email ?? "");
  const [phone, setPhone] = React.useState(user.phone ?? "");

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [hasCustomPassword, setHasCustomPassword] = React.useState(
    user.hasCustomPassword,
  );
  const isStudent = user.role === "SISWA";
  const isStudentDefaultPass = isStudent && !hasCustomPassword;

  React.useEffect(() => {
    setHasCustomPassword(user.hasCustomPassword);
  }, [user.hasCustomPassword]);

  const [savingProfile, startProfile] = React.useTransition();
  const [savingPass, startPass] = React.useTransition();

  const onSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    startProfile(async () => {
      const res = await updateProfileAction({ name, email, phone });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    startPass(async () => {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (res.ok) {
        toast.success(res.message);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setHasCustomPassword(true);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-border/70 pb-5">
        <Badge variant="outline" className="font-mono text-[10px] uppercase">
          PENGATURAN AKUN
        </Badge>
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          Profil &amp; Sandi
        </h1>
        <p className="text-xs text-muted-foreground">
          Perbarui informasi pribadi, kontak WhatsApp, dan keamanan kata sandi
          akun Anda.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="gap-4 py-5 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <UserCircle className="size-4 text-primary" aria-hidden="true" />
              Identitas Pengguna
            </CardTitle>
            <CardDescription className="text-xs">
              Username:{" "}
              <code className="font-mono text-foreground">{user.username}</code>{" "}
              · Role:{" "}
              <span className="font-medium text-foreground">
                {roleDisplayName(user)}
              </span>{" "}
              · Unit:{" "}
              <span className="font-medium text-foreground">
                {schoolName ?? "Yayasan (Global)"}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="p-name" className="text-xs">
                  Nama Lengkap *
                </Label>
                <Input
                  id="p-name"
                  required
                  disabled={isStudent}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {isStudent && (
                  <p className="text-[11px] text-muted-foreground">
                    Nama resmi siswa disinkronkan dari data kesiswaan (hubungi Admin untuk perubahan).
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-email" className="text-xs">
                  Email
                </Label>
                <Input
                  id="p-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-phone" className="text-xs">
                  No. WhatsApp / Telepon
                </Label>
                <Input
                  id="p-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>

              {user.rfid && (
                <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">Kartu RFID: </span>
                  <span className="font-mono font-medium">{user.rfid}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={savingProfile}
                className="gap-1.5"
              >
                {savingProfile ? (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Save className="size-3.5" aria-hidden="true" />
                )}
                Simpan Profil
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="gap-4 py-5 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <KeyRound className="size-4 text-primary" aria-hidden="true" />
              Ubah Kata Sandi
            </CardTitle>
            <CardDescription className="text-xs">
              Gunakan minimal 6 karakter kombinasi huruf dan angka.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onSavePassword} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pw-curr" className="text-xs">
                  {isStudentDefaultPass
                    ? "Kata Sandi Saat Ini / Nama Wali *"
                    : "Kata Sandi Saat Ini *"}
                </Label>
                <Input
                  id="pw-curr"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
                {isStudentDefaultPass && (
                  <p className="text-[11px] text-muted-foreground">
                    Akun siswa masih memakai nama wali/ayah/ibu sebagai sandi bawaan. Masukkan nama wali tersebut untuk mengatur kata sandi pribadi baru.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pw-new" className="text-xs">
                  Kata Sandi Baru *
                </Label>
                <Input
                  id="pw-new"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pw-conf" className="text-xs">
                  Konfirmasi Kata Sandi Baru *
                </Label>
                <Input
                  id="pw-conf"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={savingPass} className="gap-1.5">
                {savingPass ? (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <KeyRound className="size-3.5" aria-hidden="true" />
                )}
                Perbarui Kata Sandi
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
