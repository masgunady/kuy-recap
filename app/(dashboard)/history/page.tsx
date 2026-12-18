import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAccess } from "@/lib/auth/guard";
import { can } from "@/lib/auth/authorize";
import { listCreators, listRecaps } from "@/lib/history/queries";
import { HistoryManager } from "./history-manager";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const access = await requireAccess("history");
  if (!access.ok) redirect("/");

  let data: { rows: Awaited<ReturnType<typeof listRecaps>>; creators: Awaited<ReturnType<typeof listCreators>> } | null = null;
  try {
    const [rows, creators] = await Promise.all([listRecaps(db), listCreators(db)]);
    data = { rows, creators };
  } catch (e) {
    console.error("Gagal membaca history rekap:", e);
  }

  return (
    <main className="flex-1 space-y-6 p-4 md:p-8 pt-6 w-full max-w-7xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold tracking-tight">History Rekap</h2>
      {data ? (
        <HistoryManager rows={data.rows} creators={data.creators} canDelete={can(access.role, "delete_history")} />
      ) : (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Gagal membaca data dari database. Muat ulang halaman, atau coba beberapa saat lagi.
        </div>
      )}
    </main>
  );
}
