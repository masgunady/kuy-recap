import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/guard";
import { listDevices, listLines } from "@/lib/devices/queries";
import { DevicesManager } from "./devices-manager";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  // Pagar kedua selain proxy: hanya admin. Server action punya pengecekan sendiri.
  const access = await requireAccess("manage_devices");
  if (!access.ok) redirect("/");

  let data: { lines: Awaited<ReturnType<typeof listLines>>; devices: Awaited<ReturnType<typeof listDevices>> } | null =
    null;
  try {
    const [lines, devices] = await Promise.all([listLines(), listDevices()]);
    data = { lines, devices };
  } catch (e) {
    console.error("Gagal membaca device dan Line:", e);
  }

  return (
    <main className="flex-1 space-y-6 p-4 md:p-8 pt-6 w-full max-w-7xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold tracking-tight">Kelola Device dan Line</h2>
      {data ? (
        <DevicesManager lines={data.lines} devices={data.devices} />
      ) : (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Gagal membaca data dari database. Muat ulang halaman, atau coba beberapa saat lagi.
        </div>
      )}
    </main>
  );
}
