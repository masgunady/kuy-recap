"use client";

import { useActionState } from "react";
import Image from "next/image";
import { loginAction } from "@/app/actions/auth-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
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
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
            <Button type="submit" disabled={pending}>{pending ? "Memproses..." : "Masuk"}</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
