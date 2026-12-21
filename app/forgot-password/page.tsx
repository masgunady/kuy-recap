"use client";

import { useActionState } from "react";
import Image from "next/image";
import Link from "next/link";
import { requestResetAction } from "@/app/actions/password-reset-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(requestResetAction, undefined);
  return (
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat opacity-35"
        style={{ backgroundImage: "url(/peruri.jpg)" }}
      />
      <Card className="w-full max-w-sm animate-in fade-in-0 slide-in-from-bottom-2 duration-500 motion-reduce:animate-none">
        <CardHeader className="items-center gap-4">
          <Image src="/apps-logo.png" alt="RiCap Logo" width={0} height={0} sizes="100vw" style={{ width: "140px", height: "auto" }} priority />
          <CardTitle>Lupa password</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {state?.ok ? (
            <p role="status" className="text-sm">{state.message}</p>
          ) : (
            <form action={action} className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">Masukkan email akun Anda. Kami akan mengirim tautan untuk mengatur password baru.</p>
              <div className="flex flex-col gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="username" required maxLength={254} />
              </div>
              {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
              <Button type="submit" disabled={pending}>{pending ? "Mengirim..." : "Kirim tautan reset"}</Button>
            </form>
          )}
          <Link href="/login" className="text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            Kembali ke halaman masuk
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
