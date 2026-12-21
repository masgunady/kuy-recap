import { Loader2 } from "lucide-react";

function Bone({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted-foreground/15 ${className}`} />;
}

// Kerangka halaman yang diburamkan dengan spinner di tengah, dipakai oleh loading.tsx
// selagi data halaman (server component) belum siap.
export function PageLoading() {
  return (
    <div role="status" aria-live="polite" className="relative flex-1 p-4 pt-6 md:p-8 w-full max-w-7xl mx-auto">
      <span className="sr-only">Memuat halaman…</span>
      <div aria-hidden className="space-y-6 blur-[3px] select-none">
        <div className="flex items-center justify-between gap-4">
          <Bone className="h-8 w-56" />
          <Bone className="h-9 w-32" />
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-sm space-y-4">
          <Bone className="h-5 w-40" />
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex gap-4">
                <Bone className="h-6 w-1/4" />
                <Bone className="h-6 flex-1" />
                <Bone className="h-6 w-1/6" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="absolute inset-0 flex items-start justify-center pt-40 animate-in fade-in-0 duration-300">
        <div className="flex items-center gap-3 rounded-full border bg-background/90 px-4 py-2 text-sm text-muted-foreground shadow-md">
          <Loader2 className="h-4 w-4 animate-spin text-primary motion-reduce:animate-none" />
          Memuat data…
        </div>
      </div>
    </div>
  );
}
