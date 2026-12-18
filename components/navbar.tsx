"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import Image from "next/image";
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
      color: "text-sky-400",
      bg: "bg-sky-400",
    },
    {
      href: "/biostar",
      label: "Biostar Mode",
      color: "text-teal-500",
      bg: "bg-teal-500",
    },
    {
      href: "/fr",
      label: "FR Mode",
      color: "text-cyan-400",
      bg: "bg-cyan-400",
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
    <nav className="border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <Image
            src="/apps-logo.png"
            alt="RiCap Logo"
            width={0}
            height={0}
            sizes="100vw"
            style={{ width: "110px", height: "auto" }} // Mengunci lebar, tinggi auto
            priority
          />
        </div>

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
