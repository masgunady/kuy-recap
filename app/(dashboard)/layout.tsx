import { Navbar } from "@/components/navbar";
import { PageBackground } from "@/components/page-background";
import { Footer } from "@/components/footer";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/guard";
import { can } from "@/lib/auth/authorize";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Pagar kedua setelah proxy.ts: sesi harus valid dan user aktif.
  const access = await requireAccess("recap");
  if (!access.ok) redirect("/login");

  return (
    <div className="relative flex min-h-screen flex-col">
      <PageBackground variant="dashboard" />
      <Navbar
        canViewHistory={can(access.role, "history")}
        canManageDevices={can(access.role, "manage_devices")}
        canManageEmployees={can(access.role, "manage_employees")}
        canManageUsers={can(access.role, "manage_users")}
      />
      <div className="flex-1 container mx-auto">{children}</div>
      <Footer />
    </div>
  );
}
