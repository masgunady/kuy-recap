"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, UserCheck, UserX } from "lucide-react";
import {
  applyEmployeeImportAction,
  createEmployeeAction,
  previewEmployeeImportAction,
  setEmployeeActiveAction,
  updateEmployeeAction,
  type ActionResult,
  type ImportSummary,
} from "@/app/actions/employee-actions";
import { checkNp } from "@/lib/employees/validation";
import { nextSort, sortEmployees, type Sort, type SortKey } from "@/lib/employees/sort";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type EmployeeRow = {
  id: string;
  nik: string;
  npAsli: string;
  nama: string | null;
  jabatan: string | null;
  kodeUnit: string | null;
  unitKerja: string | null;
  departemen: string | null;
  isActive: boolean;
};

const PAGE_SIZE = 40;
const EMPTY = { np: "", nama: "", jabatan: "", kodeUnit: "", unitKerja: "", departemen: "" };

function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
      {message}
    </div>
  );
}

// Nama: boleh membungkus, dipotong 2 baris, isi lengkap lewat tooltip.
function TextCell({ value }: { value: string | null }) {
  return (
    <TableCell className="whitespace-normal text-xs">
      <div className="line-clamp-2 break-words" title={value ?? undefined}>
        {value ?? "-"}
      </div>
    </TableCell>
  );
}

function SortButton({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  sort: Sort;
  onSort: (k: SortKey) => void;
}) {
  const active = sort?.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      title={`Urutkan berdasarkan ${label}`}
      className={`inline-flex items-center gap-1 rounded px-1 -mx-1 hover:bg-slate-200/60 focus-visible:outline-2 focus-visible:outline-sky-500 ${active ? "text-slate-900" : ""}`}
    >
      {label}
      <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
    </button>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
    >
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportSummary | null>(null);
  const [done, setDone] = useState<(ImportSummary & { added: number; updated: number }) | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setFile(null);
    setPreview(null);
    setDone(null);
    setError(null);
    setUpdateExisting(false);
  }
  function close() {
    if (pending) return;
    reset();
    onClose();
  }
  function body() {
    const fd = new FormData();
    if (file) fd.set("file", file);
    fd.set("updateExisting", String(updateExisting));
    return fd;
  }
  function call<T>(fn: () => Promise<ActionResult<T>>, onOk: (d: T) => void) {
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) onOk(r.data as T);
        else setError(r.error);
      } catch {
        setError("Gagal menghubungi server.");
      }
    });
  }

  const report = done ?? preview;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Impor karyawan (CSV / xlsx)</DialogTitle>
          <DialogDescription>
            Kolom dikenali dari header baris pertama: NP, Nama, Jabatan, Kode Unit, Unit Kerja, Departemen (NP wajib).
            Data baru ditambahkan. Karyawan yang tidak ada di file tidak diubah. Untuk xlsx dipakai sheet BIOSTAR bila ada,
            selain itu sheet pertama. Maksimal 2 MB dan 5.000 baris.
          </DialogDescription>
        </DialogHeader>
        {!done && (
          <div className="space-y-3">
            <Input
              type="file"
              accept=".csv,.xlsx"
              disabled={pending}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setError(null);
              }}
            />
            {preview && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />
                Perbarui data karyawan yang sudah ada ({preview.existing}). Sel kosong tidak menghapus data lama, status
                aktif tidak berubah.
              </label>
            )}
          </div>
        )}
        <ErrorBox message={error} />
        {report && (
          <div className="space-y-2 text-sm" aria-live="polite">
            <p className="font-semibold">{done ? "Impor selesai" : "Pratinjau (belum ada yang disimpan)"}</p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
              <li>Baris data: {report.totalRows}</li>
              <li>
                {done ? `Ditambahkan: ${done.added}` : `Akan ditambahkan: ${report.toAdd}`}
              </li>
              <li>
                {done
                  ? `Sudah ada: ${report.existing} (diperbarui ${done.updated})`
                  : `Sudah ada di database: ${report.existing}`}
              </li>
              <li>Baris kosong: {report.blank}</li>
              <li>Duplikat di file: {report.duplicates.length}</li>
              <li>NIK tak dikenal: {report.unknown.length}</li>
            </ul>
            {report.unknown.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded border bg-amber-50 p-2 text-xs">
                <p className="mb-1 font-semibold">Baris ditolak (tidak diimpor):</p>
                {report.unknown.map((u) => (
                  <div key={`${u.row}-${u.value}`}>
                    Baris {u.row}: &quot;{u.value}&quot; — {u.reason}
                  </div>
                ))}
              </div>
            )}
            {report.duplicates.length > 0 && (
              <div className="max-h-24 overflow-y-auto rounded border bg-slate-50 p-2 text-xs">
                <p className="mb-1 font-semibold">Duplikat (baris pertama dipakai):</p>
                {report.duplicates.map((d) => (
                  <div key={`${d.row}-${d.nik}`}>
                    Baris {d.row}: {d.nik}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={pending}>
            {done ? "Tutup" : "Batal"}
          </Button>
          {!done && !preview && (
            <Button
              disabled={pending || !file}
              onClick={() => call(() => previewEmployeeImportAction(body()), setPreview)}
              className="bg-sky-600 hover:bg-sky-700 text-white"
            >
              {pending ? "Memeriksa…" : "Pratinjau"}
            </Button>
          )}
          {!done && preview && (
            <Button
              disabled={pending || (preview.toAdd === 0 && !(updateExisting && preview.existing > 0))}
              onClick={() =>
                call(
                  () => applyEmployeeImportAction(body()),
                  (d) => {
                    setDone(d);
                    router.refresh();
                  },
                )
              }
              className="bg-sky-600 hover:bg-sky-700 text-white"
            >
              {pending ? "Menyimpan…" : "Terapkan"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EmployeesManager({ employees }: { employees: EmployeeRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [confirm, setConfirm] = useState<EmployeeRow | null>(null);
  const [filter, setFilter] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [sort, setSort] = useState<Sort>(null);
  const sentinelRef = useRef<HTMLTableRowElement>(null);
  const set = (k: keyof typeof EMPTY, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function run(fn: () => Promise<ActionResult>, onOk?: () => void) {
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          onOk?.();
          router.refresh();
        } else setError(r.error);
      } catch {
        setError("Gagal menghubungi server.");
      }
    });
  }

  function startAdd() {
    setError(null);
    setEditing(null);
    setForm(EMPTY);
    setOpen(true);
  }
  function startEdit(e: EmployeeRow) {
    setError(null);
    setEditing(e);
    setForm({
      np: e.npAsli,
      nama: e.nama ?? "",
      jabatan: e.jabatan ?? "",
      kodeUnit: e.kodeUnit ?? "",
      unitKerja: e.unitKerja ?? "",
      departemen: e.departemen ?? "",
    });
    setOpen(true);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(() => (editing ? updateEmployeeAction(editing.id, form) : createEmployeeAction(form)), () => setOpen(false));
  }

  const q = filter.trim().toLowerCase();
  const filtered = q
    ? employees.filter((e) =>
        `${e.nik} ${e.npAsli} ${e.nama ?? ""} ${e.jabatan ?? ""} ${e.unitKerja ?? ""} ${e.departemen ?? ""}`
          .toLowerCase()
          .includes(q),
      )
    : employees;
  const shown = sortEmployees(filtered, sort);
  const rendered = shown.slice(0, visible);
  const hasMore = rendered.length < shown.length;
  const activeCount = employees.filter((e) => e.isActive).length;
  const ariaSort = (k: SortKey) =>
    sort?.key === k ? (sort.dir === "asc" ? ("ascending" as const) : ("descending" as const)) : undefined;
  function toggleSort(k: SortKey) {
    setSort((cur) => nextSort(cur, k));
    setVisible(PAGE_SIZE);
  }
  const npPreview = form.np.trim() ? checkNp(form.np) : null;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const root = el.closest<HTMLElement>('[data-slot="table-container"]');
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((x) => x.isIntersecting)) setVisible((v) => v + PAGE_SIZE);
      },
      { root, rootMargin: "80px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, visible]);

  return (
    <Card className="border-sky-100 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between border-b bg-slate-50/50 py-3">
        <CardTitle className="text-base">
          Karyawan ({employees.length}, aktif {activeCount})
        </CardTitle>
        <div className="space-x-2">
          <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
            Impor CSV/xlsx
          </Button>
          <Button size="sm" onClick={startAdd} className="bg-sky-600 hover:bg-sky-700 text-white">
            Tambah Karyawan
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {!open && !confirm && <ErrorBox message={error} />}
        <Input
          placeholder="Cari NIK, nama, jabatan, unit, atau departemen…"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setVisible(PAGE_SIZE);
          }}
        />
        {/* Layout tetap: kolom identitas berlebar tetap, kolom teks bebas berbagi sisa lebar dan dipotong 2 baris. */}
        <Table className="table-fixed min-w-[720px] md:min-w-0" containerClassName="h-[calc(100vh-26rem)] overflow-y-auto">
          <colgroup>
            <col className="w-12" />
            <col className="w-36" />
            <col className="w-[30%]" />
            <col />
            <col className="w-24" />
            <col className="w-24" />
          </colgroup>
          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-50 [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
            <TableRow>
              <TableHead>No</TableHead>
              <TableHead aria-sort={ariaSort("nik")}><SortButton label="NIK" sortKey="nik" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("nama")}><SortButton label="Nama" sortKey="nama" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("jabatan") ?? ariaSort("unitKerja")}>
                <SortButton label="Jabatan" sortKey="jabatan" sort={sort} onSort={toggleSort} />
                {" / "}
                <SortButton label="Unit kerja" sortKey="unitKerja" sort={sort} onSort={toggleSort} />
              </TableHead>
              <TableHead aria-sort={ariaSort("status")}><SortButton label="Status" sortKey="status" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rendered.map((e, i) => (
              <TableRow key={e.id} className={e.isActive ? "" : "opacity-60"}>
                <TableCell className="text-xs text-muted-foreground tabular-nums">{i + 1}</TableCell>
                <TableCell className="font-mono text-xs">
                  {e.nik}
                  {e.npAsli !== e.nik && (
                    <div className="truncate text-[11px] text-muted-foreground" title={`NP asli: ${e.npAsli}`}>
                      {e.npAsli}
                    </div>
                  )}
                </TableCell>
                <TextCell value={e.nama} />
                <TableCell className="whitespace-normal text-xs">
                  <div className="line-clamp-2 break-words" title={e.jabatan ?? undefined}>
                    {e.jabatan ?? "-"}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground" title={e.unitKerja ?? undefined}>
                    {e.unitKerja ?? "-"}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge active={e.isActive} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-8 w-8"
                      disabled={pending}
                      onClick={() => startEdit(e)}
                      aria-label={`Ubah ${e.nama ?? e.nik}`}
                      title="Ubah"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-8 w-8"
                      disabled={pending}
                      onClick={() =>
                        e.isActive ? (setError(null), setConfirm(e)) : run(() => setEmployeeActiveAction(e.id, true))
                      }
                      aria-label={`${e.isActive ? "Nonaktifkan" : "Aktifkan"} ${e.nama ?? e.nik}`}
                      title={e.isActive ? "Nonaktifkan" : "Aktifkan"}
                    >
                      {e.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {hasMore && (
              <TableRow ref={sentinelRef}>
                <TableCell colSpan={6} className="py-3 text-center text-xs text-muted-foreground">
                  Memuat lebih banyak…
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          {shown.length === 0
            ? "Tidak ada karyawan yang cocok."
            : `Menampilkan ${rendered.length.toLocaleString()} dari ${shown.length.toLocaleString()} karyawan`}
        </p>
      </CardContent>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="max-w-2xl p-0">
          <form onSubmit={submit}>
            <Card className="border-0 shadow-none">
              <CardHeader>
                <DialogHeader>
                  <DialogTitle>{editing ? "Ubah Karyawan" : "Tambah Karyawan"}</DialogTitle>
                  <DialogDescription>
                    NP boleh berawalan huruf (misalnya AC123). Yang disimpan sebagai NIK adalah bentuk angkanya, dan NP asli
                    disimpan sebagai informasi.
                  </DialogDescription>
                </DialogHeader>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label htmlFor="emp-np" className="mb-1 block text-xs">NP</Label>
                    <Input id="emp-np" value={form.np} onChange={(e) => set("np", e.target.value)} maxLength={30} required />
                    {npPreview && (
                      <p className={`mt-1 text-xs ${npPreview.ok ? "text-muted-foreground" : "text-red-600"}`}>
                        {npPreview.ok ? `NIK tersimpan: ${npPreview.nik}` : "Format NP tidak valid."}
                      </p>
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <Label htmlFor="emp-nama" className="mb-1 block text-xs">Nama</Label>
                    <Input id="emp-nama" value={form.nama} onChange={(e) => set("nama", e.target.value)} maxLength={120} />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <Label htmlFor="emp-jabatan" className="mb-1 block text-xs">Jabatan</Label>
                    <Input id="emp-jabatan" value={form.jabatan} onChange={(e) => set("jabatan", e.target.value)} maxLength={120} />
                  </div>
                  <div>
                    <Label htmlFor="emp-dept" className="mb-1 block text-xs">Departemen</Label>
                    <Input id="emp-dept" value={form.departemen} onChange={(e) => set("departemen", e.target.value)} maxLength={120} />
                  </div>
                  <div>
                    <Label htmlFor="emp-kode" className="mb-1 block text-xs">Kode unit</Label>
                    <Input id="emp-kode" value={form.kodeUnit} onChange={(e) => set("kodeUnit", e.target.value)} maxLength={40} />
                  </div>
                  <div>
                    <Label htmlFor="emp-unit" className="mb-1 block text-xs">Unit kerja</Label>
                    <Input id="emp-unit" value={form.unitKerja} onChange={(e) => set("unitKerja", e.target.value)} maxLength={120} />
                  </div>
                </div>
                <ErrorBox message={open ? error : null} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Batal</Button>
                  <Button type="submit" disabled={pending} className="bg-sky-600 hover:bg-sky-700 text-white">
                    {pending ? "Menyimpan…" : editing ? "Simpan" : "Tambah Karyawan"}
                  </Button>
                </DialogFooter>
              </CardContent>
            </Card>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && !pending && setConfirm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nonaktifkan karyawan?</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-slate-800">{confirm?.nama ?? confirm?.nik}</span> ({confirm?.nik}) tidak
              akan dihitung sebagai Pengamanan pada rekap berikutnya. Orang ini tetap terhitung sebagai pegawai hadir
              (Total dan Line). Data tidak dihapus dan bisa diaktifkan kembali.
            </DialogDescription>
          </DialogHeader>
          <ErrorBox message={confirm ? error : null} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={pending}>Batal</Button>
            <Button
              onClick={() => confirm && run(() => setEmployeeActiveAction(confirm.id, false), () => setConfirm(null))}
              disabled={pending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {pending ? "Memproses…" : "Nonaktifkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {importOpen && <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} />}
    </Card>
  );
}
