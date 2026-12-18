import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/guard";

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
      <Navbar />
      <div className="flex-1 container mx-auto">{children}</div>
      <Footer />
    </div>
  );
}
