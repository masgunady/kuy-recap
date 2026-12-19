import { Navbar } from "@/components/navbar";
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
      <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat opacity-35"
      style={{ backgroundImage: "url(/peruri-photo.webp)" }}
    />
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
