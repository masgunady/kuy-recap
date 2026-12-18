import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/guard";
import { listEmployees } from "@/lib/employees/queries";
import { EmployeesManager } from "./employees-manager";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  // Pagar kedua selain proxy: hanya admin. Server action punya pengecekan sendiri.
  const access = await requireAccess("manage_employees");
  if (!access.ok) redirect("/");

  let employees: Awaited<ReturnType<typeof listEmployees>> | null = null;
  try {
    employees = await listEmployees();
  } catch (e) {
    console.error("Gagal membaca karyawan pengamanan:", e);
  }

  return (
    <main className="flex-1 space-y-6 p-4 md:p-8 pt-6 w-full max-w-7xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold tracking-tight">Kelola Karyawan Pengamanan</h2>
      {employees ? (
        <EmployeesManager employees={employees} />
      ) : (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Gagal membaca data dari database. Muat ulang halaman, atau coba beberapa saat lagi.
        </div>
      )}
    </main>
  );
}
