import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hashResetToken, looksLikeToken } from "@/lib/auth/reset-token";
import { isResetTokenUsable } from "@/lib/auth/reset-queries";
import { ResetForm } from "./reset-form";

// Token ada di URL: jangan bocor lewat header Referer.
export const metadata: Metadata = { title: "Atur password baru", referrer: "no-referrer", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const usable = looksLikeToken(token) && (await isResetTokenUsable(db, hashResetToken(token), new Date()));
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
          <CardTitle>Atur password baru</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {usable ? (
            <ResetForm token={token} />
          ) : (
            <>
              <p role="alert" className="text-sm text-red-600">Tautan reset tidak valid atau sudah kedaluwarsa.</p>
              <Link href="/forgot-password" className="text-center text-sm underline underline-offset-4">Minta tautan baru</Link>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
