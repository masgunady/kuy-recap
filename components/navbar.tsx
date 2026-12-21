"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/actions/auth-actions";

export function Navbar({
  canManageDevices = false,
  canManageEmployees = false,
  canViewHistory = false,
  canManageUsers = false,
}: {
  canManageDevices?: boolean;
  canManageEmployees?: boolean;
  canViewHistory?: boolean;
  canManageUsers?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const routes = [
    {
      href: "/",
      label: "Cross System Mode",
      color: "text-brand-400",
      bg: "bg-brand-400",
    },
    ...(canViewHistory
      ? [{ href: "/history", label: "History Rekap", color: "text-slate-600", bg: "bg-slate-500" }]
      : []),
    ...(canManageDevices
      ? [{ href: "/devices", label: "Kelola Device", color: "text-slate-600", bg: "bg-slate-500" }]
      : []),
    ...(canManageEmployees
      ? [{ href: "/employees", label: "Kelola Karyawan", color: "text-slate-600", bg: "bg-slate-500" }]
      : []),
    ...(canManageUsers
      ? [{ href: "/users", label: "Kelola User", color: "text-slate-600", bg: "bg-slate-500" }]
      : []),
  ];

  const currentRoute = routes.find((r) => r.href === pathname) || routes[0];
  const otherRoutes = routes.filter((r) => r.href !== pathname);

  return (
    <nav className="sticky top-0 z-20 border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-6">
        <Link href="/" aria-label="Kembali ke beranda" className="flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
          <Image src="/ricap-logo.svg" alt="" width={36} height={36} unoptimized className="h-9 w-9 rounded-md shadow-sm" priority />
          <div className="flex flex-col">
            <span className="font-headline text-base font-semibold leading-none text-brand-900">RiCap</span>
            <span className="text-xs font-semibold leading-tight text-ink-soft">Peruri Recap</span>
          </div>
        </Link>

        {/* 3. Hubungkan state 'open' ke Sheet */}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon">
              <Menu className="h-6 w-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[250px]">
            <SheetHeader>
              <SheetTitle className="text-left">Switch Mode</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-4 mt-8">
              {otherRoutes.map((route) => (
                <Link
                  key={route.href}
                  href={route.href}
                  // 4. Tambahkan onClick untuk menutup sheet
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-lg border transition-all hover:bg-slate-50",
                    route.color,
                    "border-slate-100 font-semibold",
                  )}
                >
                  <div className={cn("h-3 w-3 rounded-full", route.bg)} />
                  {route.label}
                </Link>
              ))}
            </div>
            <form action={logoutAction} className="mt-8">
              <Button type="submit" variant="outline" className="w-full">Keluar</Button>
            </form>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
