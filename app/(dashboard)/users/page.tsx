import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/guard";
import { listUsers } from "@/lib/users/queries";
import { isPendingInvite } from "@/lib/users/rules";
import { UsersManager } from "./users-manager";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  // Pagar kedua selain proxy: hanya admin. Server action punya pengecekan sendiri.
  const access = await requireAccess("manage_users");
  if (!access.ok) redirect("/");

  let users: { id: string; email: string; np: string | null; name: string; role: "admin" | "operator"; isActive: boolean; createdByName: string | null; createdAt: string; lastLoginAt: string | null; pending: boolean }[] | null = null;
  try {
    users = (await listUsers()).map((u) => ({
      id: u.id,
      email: u.email,
      np: u.np,
      name: u.name,
      role: u.role,
      isActive: u.isActive,
      createdByName: u.createdByName,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      pending: isPendingInvite(u),
    }));
  } catch (e) {
    console.error("Gagal membaca daftar user:", e);
  }

  return (
    <main className="flex-1 space-y-6 p-4 md:p-8 pt-6 w-full max-w-7xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold tracking-tight">Kelola User</h2>
      {users ? (
        <UsersManager users={users} currentUserId={access.userId} />
      ) : (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Gagal membaca data dari database. Muat ulang halaman, atau coba beberapa saat lagi.
        </div>
      )}
    </main>
  );
}
