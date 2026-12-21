import { Loader2 } from "lucide-react";

// Hanya spinner di tengah, tanpa kerangka kartu, supaya foto latar di layout tetap terlihat penuh.
// Dipakai oleh loading.tsx selagi data halaman (server component) belum siap.
export function PageLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] items-center justify-center animate-in fade-in-0 duration-300"
    >
      <div className="flex items-center gap-3 rounded-full border bg-background/90 px-5 py-3 text-sm text-muted-foreground shadow-md backdrop-blur-sm">
        <Loader2 className="h-4 w-4 animate-spin text-primary motion-reduce:animate-none" />
        Memuat data…
      </div>
    </div>
  );
}
