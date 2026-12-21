"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Power, PowerOff } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createDeviceAction,
  createLineAction,
  setDeviceActiveAction,
  setLineActiveAction,
  updateDeviceAction,
  updateLineAction,
  type ActionResult,
} from "@/app/actions/device-actions";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SortButton, ariaSortOf } from "@/components/ui/sort-button";
import { nextSort } from "@/lib/table-sort";
import { sortDevices, sortLines, type DeviceSort, type DeviceSortKey, type LineSort, type LineSortKey } from "@/lib/devices/sort";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Site = "JAKARTA" | "KARAWANG" | "BELUM_DITENTUKAN";
type LineRow = { id: string; name: string; site: Site; isActive: boolean; activeDevices: number };
type DeviceRow = {
  id: string;
  source: "FR" | "BIOSTAR";
  doorName: string;
  doorKey: string;
  deviceCode: string | null;
  deviceId: string | null;
  ip: string | null;
  isMobile: boolean;
  lineId: string;
  lineName: string;
  isActive: boolean;
};

const SITE_LABEL: Record<Site, string> = {
  JAKARTA: "Jakarta",
  KARAWANG: "Karawang",
  BELUM_DITENTUKAN: "Belum ditentukan",
};

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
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
  return { pending, error, run, clear: () => setError(null) };
}

function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
      {message}
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${active ? "bg-[#3E3EF0] text-white" : "bg-slate-200 text-slate-600"}`}
    >
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function ConfirmDeactivate({
  target,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  target: { kind: "Line" | "Device"; name: string } | null;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !pending && onCancel()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nonaktifkan {target?.kind}?</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-slate-800 break-all">{target?.name}</span>
            {target?.kind === "Device"
              ? " tidak akan dikenali lagi saat rekap: tap di door ini muncul sebagai peringatan perangkat belum terdata. Data tidak dihapus dan bisa diaktifkan kembali."
              : " tidak bisa dipilih untuk device baru. Data tidak dihapus dan bisa diaktifkan kembali."}
          </DialogDescription>
        </DialogHeader>
        <ErrorBox message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={pending}>Batal</Button>
          <Button onClick={onConfirm} disabled={pending} className="bg-red-600 text-white hover:bg-red-700">
            {pending ? "Memproses…" : "Nonaktifkan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LineSection({ lines }: { lines: LineRow[] }) {
  const { pending, error, run, clear } = useRun();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LineRow | null>(null);
  const [name, setName] = useState("");
  const [site, setSite] = useState<Site>("BELUM_DITENTUKAN");
  const [confirm, setConfirm] = useState<LineRow | null>(null);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<LineSort>(null);

  const q = filter.trim().toLowerCase();
  const filtered = q
    ? lines.filter((l) => `${l.name} ${SITE_LABEL[l.site]}`.toLowerCase().includes(q))
    : lines;
  const shown = sortLines(filtered, sort);
  const th = (key: LineSortKey, label: string) => (
    <TableHead aria-sort={ariaSortOf(sort, key)} className={key === "activeDevices" ? "text-right" : undefined}>
      <SortButton label={label} sortKey={key} sort={sort} onSort={(k) => setSort((c) => nextSort(c, k))} />
    </TableHead>
  );

  function startAdd() {
    clear();
    setEditing(null);
    setName("");
    setSite("BELUM_DITENTUKAN");
    setOpen(true);
  }
  function startEdit(l: LineRow) {
    clear();
    setEditing(l);
    setName(l.name);
    setSite(l.site);
    setOpen(true);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => (editing ? updateLineAction(editing.id, { name, site }) : createLineAction({ name, site })),
      () => setOpen(false),
    );
  }

  return (
    <Card className="border-brand-100 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between border-b bg-slate-50/50 py-3">
        <CardTitle className="text-base">Line ({lines.length})</CardTitle>
        <Button size="sm" onClick={startAdd} className="bg-brand-600 hover:bg-brand-700 text-white">
          Tambah Line
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {!open && !confirm && <ErrorBox message={error} />}
        <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
          <DialogContent className="max-w-2xl p-0">
            <form onSubmit={submit}>
              <Card className="border-0 shadow-none">
                <CardHeader>
                  <DialogHeader>
                    <DialogTitle>{editing ? "Ubah Line" : "Tambah Line"}</DialogTitle>
                    <DialogDescription>
                      Site menentukan apakah orang di Line ini dihitung Jakarta, Karawang, atau Belum ditentukan pada rekap.
                    </DialogDescription>
                  </DialogHeader>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="md:col-span-2">
                      <Label htmlFor="line-name" className="mb-1 block text-xs">Nama Line</Label>
                      <Input id="line-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
                    </div>
                    <div>
                      <Label htmlFor="line-site" className="mb-1 block text-xs">Site</Label>
                      <NativeSelect id="line-site" value={site} onChange={(e) => setSite(e.target.value as Site)}>
                        {(Object.keys(SITE_LABEL) as Site[]).map((s) => (
                          <option key={s} value={s}>{SITE_LABEL[s]}</option>
                        ))}
                      </NativeSelect>
                    </div>
                  </div>
                  <ErrorBox message={open ? error : null} />
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Batal</Button>
                    <Button type="submit" disabled={pending} className="bg-brand-600 hover:bg-brand-700 text-white">
                      {pending ? "Menyimpan…" : editing ? "Simpan" : "Tambah Line"}
                    </Button>
                  </DialogFooter>
                </CardContent>
              </Card>
            </form>
          </DialogContent>
        </Dialog>
        <ConfirmDeactivate
          target={confirm ? { kind: "Line", name: confirm.name } : null}
          pending={pending}
          error={error}
          onCancel={() => setConfirm(null)}
          onConfirm={() => confirm && run(() => setLineActiveAction(confirm.id, false), () => setConfirm(null))}
        />
        <Input placeholder="Cari nama Line atau Site…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div>
          <Table className="min-w-[520px]" containerClassName="h-[calc(100vh-26rem)] overflow-y-auto">
            <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-50 [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
              <TableRow>
                {th("name", "Nama")}
                {th("site", "Site")}
                {th("activeDevices", "Device aktif")}
                {th("status", "Status")}
                <TableHead className="w-24 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((l) => (
                <TableRow key={l.id} className={l.isActive ? "" : "opacity-60"}>
                  <TableCell className="font-medium">{l.name}</TableCell>
                  <TableCell>{SITE_LABEL[l.site]}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.activeDevices}</TableCell>
                  <TableCell><StatusBadge active={l.isActive} /></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <IconButton label={`Ubah ${l.name}`} disabled={pending} onClick={() => startEdit(l)}>
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        label={`${l.isActive ? "Nonaktifkan" : "Aktifkan"} ${l.name}`}
                        disabled={pending}
                        onClick={() =>
                          l.isActive ? (clear(), setConfirm(l)) : run(() => setLineActiveAction(l.id, true))
                        }
                      >
                        {l.isActive ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                      </IconButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">
          {shown.length === 0
            ? "Tidak ada Line yang cocok."
            : `Menampilkan ${shown.length.toLocaleString()} dari ${lines.length.toLocaleString()} Line`}
        </p>
      </CardContent>
    </Card>
  );
}

const PAGE_SIZE = 40;

const EMPTY_DEVICE = { source: "FR" as "FR" | "BIOSTAR", doorName: "", deviceCode: "", deviceId: "", ip: "", lineId: "", isMobile: false };

function DeviceSection({ lines, devices }: { lines: LineRow[]; devices: DeviceRow[] }) {
  const { pending, error, run, clear } = useRun();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DeviceRow | null>(null);
  const [form, setForm] = useState(EMPTY_DEVICE);
  const [filter, setFilter] = useState("");
  const [confirm, setConfirm] = useState<DeviceRow | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [sort, setSort] = useState<DeviceSort>(null);
  const sentinelRef = useRef<HTMLTableRowElement>(null);
  const set = <K extends keyof typeof EMPTY_DEVICE>(k: K, v: (typeof EMPTY_DEVICE)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const selectable = lines.filter((l) => l.isActive || l.id === editing?.lineId);

  function startAdd() {
    clear();
    setEditing(null);
    setForm(EMPTY_DEVICE);
    setOpen(true);
  }
  function startEdit(d: DeviceRow) {
    clear();
    setEditing(d);
    setForm({
      source: d.source,
      doorName: d.doorName,
      deviceCode: d.deviceCode ?? "",
      deviceId: d.deviceId ?? "",
      ip: d.ip ?? "",
      lineId: d.lineId,
      isMobile: d.isMobile,
    });
    setOpen(true);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => (editing ? updateDeviceAction(editing.id, form) : createDeviceAction(form)),
      () => setOpen(false),
    );
  }

  const q = filter.trim().toLowerCase();
  const filtered = q
    ? devices.filter((d) => `${d.doorName} ${d.lineName} ${d.deviceCode ?? ""} ${d.ip ?? ""}`.toLowerCase().includes(q))
    : devices;
  const shown = sortDevices(filtered, sort);
  const rendered = shown.slice(0, visible);
  const th = (key: DeviceSortKey, label: string) => (
    <TableHead aria-sort={ariaSortOf(sort, key)}>
      <SortButton
        label={label}
        sortKey={key}
        sort={sort}
        onSort={(k) => {
          setSort((c) => nextSort(c, k));
          setVisible(PAGE_SIZE);
        }}
      />
    </TableHead>
  );
  const hasMore = rendered.length < shown.length;

  // Infinite scroll: saat penanda di dasar tabel terlihat, tampilkan 40 baris berikutnya.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const root = el.closest<HTMLElement>('[data-slot="table-container"]');
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVisible((v) => v + PAGE_SIZE);
      },
      { root, rootMargin: "80px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, visible]);

  return (
    <Card className="border-brand-100 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between border-b bg-slate-50/50 py-3">
        <CardTitle className="text-base">Device/Perangkat Absensi ({devices.length})</CardTitle>
        <Button size="sm" onClick={startAdd} className="bg-brand-600 hover:bg-brand-700 text-white">
          Tambah Device
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {!open && !confirm && <ErrorBox message={error} />}
        <Input placeholder="Cari door, Line, kode, atau IP…" value={filter} onChange={(e) => {
            setFilter(e.target.value);
            setVisible(PAGE_SIZE);
          }}
        />
        <div>
          <Table className="min-w-[800px]" containerClassName="h-[calc(100vh-26rem)] overflow-y-auto">
            <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-50 [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
              <TableRow>
                <TableHead className="w-12">No</TableHead>
                {th("source", "Sumber")}
                {th("doorName", "Nama door")}
                {th("doorKey", "Kunci")}
                {th("lineName", "Line")}
                {th("ip", "IP")}
                {th("status", "Status")}
                <TableHead className="w-24 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rendered.map((d, i) => (
                <TableRow key={d.id} className={d.isActive ? "" : "opacity-60"}>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">{i + 1}</TableCell>
                  <TableCell className="text-xs">{d.source}</TableCell>
                  <TableCell className="text-xs">
                    {d.doorName}
                    {d.isMobile && (
                      <span className="ml-1.5 rounded bg-ungu-100 px-1.5 py-0.5 text-[10px] font-semibold text-ungu-700" title="Line dipilih per rekap">
                        Bergerak
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">{d.doorKey}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{d.lineName}</TableCell>
                  <TableCell className="text-xs">{d.ip ?? "-"}</TableCell>
                  <TableCell><StatusBadge active={d.isActive} /></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <IconButton label={`Ubah ${d.doorName}`} disabled={pending} onClick={() => startEdit(d)}>
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        label={`${d.isActive ? "Nonaktifkan" : "Aktifkan"} ${d.doorName}`}
                        disabled={pending}
                        onClick={() =>
                          d.isActive ? (clear(), setConfirm(d)) : run(() => setDeviceActiveAction(d.id, true))
                        }
                      >
                        {d.isActive ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                      </IconButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {hasMore && (
                <TableRow ref={sentinelRef}>
                  <TableCell colSpan={8} className="py-3 text-center text-xs text-muted-foreground">
                    Memuat lebih banyak…
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">
          Menampilkan {rendered.length.toLocaleString()} dari {shown.length.toLocaleString()} device
        </p>
      </CardContent>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="max-w-2xl p-0">
          <form onSubmit={submit}>
            <Card className="border-0 shadow-none">
              <CardHeader>
                <DialogHeader>
                  <DialogTitle>{editing ? "Ubah Device" : "Tambah Device"}</DialogTitle>
                  <DialogDescription>
                    Kunci pencocokan dihitung otomatis: FR memakai kode (Fnnn) di akhir nama, Biostar memakai nama lokasi tanpa awalan [nn].
                  </DialogDescription>
                </DialogHeader>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label htmlFor="dev-source" className="mb-1 block text-xs">Sumber</Label>
                    <NativeSelect id="dev-source" value={form.source} onChange={(e) => set("source", e.target.value as "FR" | "BIOSTAR")}>
                      <option value="FR">FR</option>
                      <option value="BIOSTAR">Biostar</option>
                    </NativeSelect>
                  </div>
                  <div className="md:col-span-2">
                    <Label htmlFor="dev-line" className="mb-1 block text-xs">Line</Label>
                    <NativeSelect id="dev-line" value={form.lineId} onChange={(e) => set("lineId", e.target.value)} required>
                      <option value="">Pilih Line…</option>
                      {selectable.map((l) => (
                        <option key={l.id} value={l.id}>{l.name} ({SITE_LABEL[l.site]})</option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>
                <div>
                  <Label htmlFor="dev-door" className="mb-1 block text-xs">Nama door (persis seperti di CSV)</Label>
                  <Input id="dev-door" value={form.doorName} onChange={(e) => set("doorName", e.target.value)} maxLength={200} required />
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <Label htmlFor="dev-code" className="mb-1 block text-xs">Kode (opsional)</Label>
                    <Input id="dev-code" value={form.deviceCode} onChange={(e) => set("deviceCode", e.target.value)} maxLength={20} />
                  </div>
                  <div>
                    <Label htmlFor="dev-id" className="mb-1 block text-xs">Device ID (opsional)</Label>
                    <Input id="dev-id" value={form.deviceId} onChange={(e) => set("deviceId", e.target.value)} maxLength={40} />
                  </div>
                  <div>
                    <Label htmlFor="dev-ip" className="mb-1 block text-xs">IP (opsional)</Label>
                    <Input id="dev-ip" value={form.ip} onChange={(e) => set("ip", e.target.value)} maxLength={15} />
                  </div>
                </div>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={form.isMobile} onChange={(e) => set("isMobile", e.target.checked)} />
                  <span>
                    Perangkat bergerak (mis. Reader Mobile)
                    <span className="block text-xs text-muted-foreground">
                      Lokasinya berpindah, jadi saat rekap Line-nya bisa dipilih per rekap. Line di atas dipakai bila tidak dipilih.
                    </span>
                  </span>
                </label>
                <ErrorBox message={open ? error : null} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Batal</Button>
                  <Button type="submit" disabled={pending} className="bg-brand-600 hover:bg-brand-700 text-white">
                    {pending ? "Menyimpan…" : editing ? "Simpan" : "Tambah Device"}
                  </Button>
                </DialogFooter>
              </CardContent>
            </Card>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeactivate
        target={confirm ? { kind: "Device", name: confirm.doorName } : null}
        pending={pending}
        error={error}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && run(() => setDeviceActiveAction(confirm.id, false), () => setConfirm(null))}
      />
    </Card>
  );
}

export function DevicesManager({ lines, devices }: { lines: LineRow[]; devices: DeviceRow[] }) {
  return (
    <Tabs defaultValue="device" className="space-y-4">
      <TabsList className="w-full sm:w-fit">
        <TabsTrigger value="device" className="group/tab">Device <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-800 group-data-[state=active]/tab:bg-white/20 group-data-[state=active]/tab:text-white">{devices.length}</span></TabsTrigger>
        <TabsTrigger value="line" className="group/tab">Line <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-800 group-data-[state=active]/tab:bg-white/20 group-data-[state=active]/tab:text-white">{lines.length}</span></TabsTrigger>
      </TabsList>
      <TabsContent value="device">
        <DeviceSection lines={lines} devices={devices} />
      </TabsContent>
      <TabsContent value="line">
        <LineSection lines={lines} />
      </TabsContent>
    </Tabs>
  );
}
