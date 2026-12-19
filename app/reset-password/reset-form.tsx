"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { resetPasswordAction } from "@/app/actions/password-reset-actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PASSWORD_HINT, PASSWORD_MIN } from "@/lib/auth/password-policy";

export function ResetForm({ token }: { token: string }) {
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  if (state?.ok) {
    return (
      <>
        <p role="status" className="text-sm">{state.message}</p>
        <Button asChild><Link href="/login">Masuk</Link></Button>
      </>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <p className="text-sm text-muted-foreground">{PASSWORD_HINT} Tidak boleh sama dengan password lama.</p>
      {(["password", "confirm"] as const).map((name) => (
        <div key={name} className="flex flex-col gap-2">
          <Label htmlFor={name}>{name === "password" ? "Password baru" : "Ulangi password baru"}</Label>
          <div className="relative">
            <Input id={name} name={name} type={show ? "text" : "password"} autoComplete="new-password" className="pr-10" required minLength={PASSWORD_MIN} />
            {name === "password" && (
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
                aria-pressed={show}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
      ))}
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Simpan password"}</Button>
    </form>
  );
}
