"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { loginAction } from "@/app/actions/auth-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat opacity-35"
      style={{ backgroundImage: "url(/peruri.jpg)" }}
    />
      <Card
        className={`w-full max-w-sm animate-in fade-in-0 slide-in-from-bottom-2 duration-500 motion-reduce:animate-none transition-all ${
          pending ? "scale-[0.98] opacity-60 blur-[1px]" : ""
        }`}
      >
        <CardHeader className="items-center gap-4">
          <Image
            src="/apps-logo.png"
            alt="RiCap Logo"
            width={0}
            height={0}
            sizes="100vw"
            style={{ width: "140px", height: "auto" }}
            priority
          />
          <CardTitle>Masuk</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={action} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="identifier">Email atau NP</Label>
              <Input id="identifier" name="identifier" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Link href="/forgot-password" className="self-end text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                Lupa password?
              </Link>
            </div>
            {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {pending ? "Memproses..." : "Masuk"}
            </Button>
          </form>
        </CardContent>
      </Card>
      {/* Tetap tampil sampai redirect ke halaman tujuan selesai, jadi tidak ada lompatan mendadak. */}
      {pending && (
        <div
          role="status"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/50 backdrop-blur-sm animate-in fade-in-0 duration-300"
        >
          <div className="flex items-center gap-3 rounded-full border bg-background px-5 py-3 text-sm shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Menyiapkan dashboard…
          </div>
        </div>
      )}
    </main>
  );
}
