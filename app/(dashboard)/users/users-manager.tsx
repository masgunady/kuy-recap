"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IdCard, Mail, ShieldCheck, UserCheck, UserX } from "lucide-react";
import {
  createUserAction,
  sendUserAccessEmailAction,
  setUserActiveAction,
  setUserNpAction,
  setUserRoleAction,
  type ActionResult,
} from "@/app/actions/user-actions";
import { nextSort, sortUsers, type Sort, type SortKey } from "@/lib/users/sort";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SortButton, ariaSortOf } from "@/components/ui/sort-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Role = "admin" | "operator";
type UserRow = {
  id: string;
  email: string;
  np: string | null;
  name: string;
  role: Role;
  isActive: boolean;
  createdByName: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  pending: boolean;
};

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", operator: "Operator" };
const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
const fmtDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });

function Notice({ message, tone }: { message: string | null; tone: "error" | "info" }) {
  if (!message) return null;
  const cls = tone === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-brand-200 bg-brand-50 text-brand-800";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-md border p-2 text-sm ${cls}`}>
      {message}
    </div>
  );
}

function StatusBadge({ u }: { u: UserRow }) {
  const [cls, label] = !u.isActive
    ? ["bg-slate-200 text-slate-600", "Nonaktif"]
    : u.pending
      ? ["bg-amber-100 text-amber-700", "Menunggu aktivasi"]
      : ["bg-emerald-100 text-emerald-700", "Aktif"];
  return <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{label}</span>;
}

type Dlg =
  | { kind: "add" }
  | { kind: "role"; user: UserRow }
  | { kind: "np"; user: UserRow }
  | { kind: "deactivate"; user: UserRow }
  | { kind: "mail"; user: UserRow }
  | null;

export function UsersManager({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [form, setForm] = useState({ email: "", np: "", name: "", role: "operator" as Role });
  const [newRole, setNewRole] = useState<Role>("operator");
  const [newNp, setNewNp] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<Sort>(null);

  function run<T>(fn: () => Promise<ActionResult<T>>, okMessage: string, onOk?: () => void) {
    setError(null);
    setInfo(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          onOk?.();
          setDlg(null);
          setInfo(r.notice ?? okMessage);
          router.refresh();
        } else setError(r.error);
      } catch {
        setError("Gagal menghubungi server.");
      }
    });
  }
  function open(d: Dlg) {
    setError(null);
    setInfo(null);
    if (d?.kind === "role") setNewRole(d.user.role === "admin" ? "operator" : "admin");
    if (d?.kind === "np") setNewNp(d.user.np ?? "");
    if (d?.kind === "add") setForm({ email: "", np: "", name: "", role: "operator" });
    setDlg(d);
  }

  const q = filter.trim().toLowerCase();
  const filtered = q ? users.filter((u) => `${u.email} ${u.np ?? ""} ${u.name} ${u.role}`.toLowerCase().includes(q)) : users;
  const shown = sortUsers(filtered, sort);
  const activeAdmins = users.filter((u) => u.role === "admin" && u.isActive).length;
  const ariaSort = (k: SortKey) => ariaSortOf(sort, k);
  const toggleSort = (k: SortKey) => setSort((cur) => nextSort(cur, k));
  const modalError = dlg ? error : null;

  return (
    <Card className="border-brand-100 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b bg-slate-50/50 py-3">
        <CardTitle className="text-base">
          User Pengelola Aplikasi ({users.length}, admin aktif {activeAdmins})
        </CardTitle>
        <Button size="sm" onClick={() => open({ kind: "add" })} className="bg-brand-600 hover:bg-brand-700 text-white">
          Tambah User
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {!dlg && <Notice message={error} tone="error" />}
        {!dlg && <Notice message={info} tone="info" />}
        <Input placeholder="Cari email, NP, nama, atau role…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <Table className="min-w-[900px] md:min-w-0 table-fixed" containerClassName="max-h-[calc(100vh-26rem)] overflow-y-auto">
          <colgroup>
            <col className="w-[27%]" />
            <col className="w-24" />
            <col className="w-36" />
            <col className="w-[14%]" />
            <col className="w-28" />
            <col className="w-36" />
            <col className="w-40" />
          </colgroup>
          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-50 [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
            <TableRow>
              <TableHead aria-sort={ariaSort("name") ?? ariaSort("email")}>
                <SortButton label="Nama" sortKey="name" sort={sort} onSort={toggleSort} />
                {" / "}
                <SortButton label="Email" sortKey="email" sort={sort} onSort={toggleSort} />
              </TableHead>
              <TableHead aria-sort={ariaSort("role")}><SortButton label="Role" sortKey="role" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("status")}><SortButton label="Status" sortKey="status" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("createdBy")}><SortButton label="Dibuat oleh" sortKey="createdBy" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("createdAt")}><SortButton label="Dibuat" sortKey="createdAt" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("lastLoginAt")}><SortButton label="Login terakhir" sortKey="lastLoginAt" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((u) => {
              const self = u.id === currentUserId;
              const selfHint = self ? " (akun Anda sendiri)" : "";
              return (
                <TableRow key={u.id} className={u.isActive ? "" : "opacity-60"}>
                  <TableCell className="whitespace-normal text-xs">
                    <div className="truncate font-medium" title={u.name}>{u.name}{self && <span className="ml-1 text-[11px] font-normal text-muted-foreground">(Anda)</span>}</div>
                    <div className="truncate text-[11px] text-muted-foreground" title={u.email}>{u.email}</div>
                    <div className="truncate text-[11px] text-muted-foreground">NP: {u.np ?? "-"}</div>
                  </TableCell>
                  <TableCell className="text-xs">{ROLE_LABEL[u.role]}</TableCell>
                  <TableCell><StatusBadge u={u} /></TableCell>
                  <TableCell className="truncate text-xs" title={u.createdByName ?? undefined}>{u.createdByName ?? "-"}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{fmtDate.format(new Date(u.createdAt))}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{u.lastLoginAt ? fmt.format(new Date(u.lastLoginAt)) : "Belum pernah"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <IconButton label={`Ubah role ${u.name}${selfHint}`} disabled={pending || self} onClick={() => open({ kind: "role", user: u })}>
                        <ShieldCheck className="h-4 w-4" />
                      </IconButton>
                      <IconButton label={`Ubah NP ${u.name}`} disabled={pending} onClick={() => open({ kind: "np", user: u })}>
                        <IdCard className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        label={`${u.isActive ? "Nonaktifkan" : "Aktifkan"} ${u.name}${selfHint}`}
                        disabled={pending || self}
                        onClick={() => (u.isActive ? open({ kind: "deactivate", user: u }) : run(() => setUserActiveAction(u.id, true), `${u.name} diaktifkan.`))}
                      >
                        {u.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                      </IconButton>
                      <IconButton
                        label={`${u.pending ? "Kirim ulang undangan" : "Kirim tautan reset password"} ke ${u.name}${selfHint}`}
                        disabled={pending || self || !u.isActive}
                        onClick={() => open({ kind: "mail", user: u })}
                      >
                        <Mail className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          {shown.length === 0 ? "Tidak ada user yang cocok." : `Menampilkan ${shown.length} dari ${users.length} user`}
        </p>
      </CardContent>

      <Dialog open={dlg?.kind === "add"} onOpenChange={(o) => !o && !pending && setDlg(null)}>
        <DialogContent className="max-w-lg">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => createUserAction(form), `Akun ${form.name} dibuat dan email undangan dikirim.`);
            }}
          >
            <DialogHeader>
              <DialogTitle>Tambah User</DialogTitle>
              <DialogDescription>
                Tidak ada password yang diketik. User menerima email berisi tautan untuk mengatur password sendiri
                (berlaku 72 jam).
              </DialogDescription>
            </DialogHeader>
            <div>
              <Label htmlFor="usr-email" className="mb-1 block text-xs">Email</Label>
              <Input id="usr-email" type="email" value={form.email} maxLength={254} required autoComplete="off"
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="usr-np" className="mb-1 block text-xs">NP (opsional, untuk login)</Label>
              <Input id="usr-np" value={form.np} maxLength={30} autoComplete="off"
                onChange={(e) => setForm((f) => ({ ...f, np: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="usr-name" className="mb-1 block text-xs">Nama</Label>
              <Input id="usr-name" value={form.name} maxLength={120} required autoComplete="off"
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="usr-role" className="mb-1 block text-xs">Role</Label>
              <NativeSelect id="usr-role" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Role }))}>
                <option value="operator">Operator (rekap dan history)</option>
                <option value="admin">Admin (semua, termasuk kelola user)</option>
              </NativeSelect>
            </div>
            <Notice message={dlg?.kind === "add" ? modalError : null} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDlg(null)} disabled={pending}>Batal</Button>
              <Button type="submit" disabled={pending} className="bg-brand-600 hover:bg-brand-700 text-white">
                {pending ? "Membuat…" : "Buat & kirim undangan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dlg?.kind === "role"} onOpenChange={(o) => !o && !pending && setDlg(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ubah role</DialogTitle>
            <DialogDescription>
              Role <span className="font-medium text-slate-800">{dlg?.kind === "role" ? dlg.user.name : ""}</span> saat
              ini {dlg?.kind === "role" ? ROLE_LABEL[dlg.user.role] : ""}. Perubahan berlaku pada permintaan
              berikutnya, tanpa user perlu login ulang.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="usr-newrole" className="mb-1 block text-xs">Role baru</Label>
            <NativeSelect id="usr-newrole" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
              <option value="operator">Operator</option>
              <option value="admin">Admin</option>
            </NativeSelect>
          </div>
          <Notice message={dlg?.kind === "role" ? modalError : null} tone="error" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(null)} disabled={pending}>Batal</Button>
            <Button
              disabled={pending || (dlg?.kind === "role" && dlg.user.role === newRole)}
              onClick={() => dlg?.kind === "role" && run(() => setUserRoleAction(dlg.user.id, newRole), `Role ${dlg.user.name} diubah menjadi ${ROLE_LABEL[newRole]}.`)}
              className="bg-brand-600 hover:bg-brand-700 text-white"
            >
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dlg?.kind === "np"} onOpenChange={(o) => !o && !pending && setDlg(null)}>
        <DialogContent className="max-w-md">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (dlg?.kind !== "np") return;
              const u = dlg.user;
              run(() => setUserNpAction(u.id, newNp), `NP ${u.name} disimpan.`);
            }}
          >
            <DialogHeader>
              <DialogTitle>Ubah NP</DialogTitle>
              <DialogDescription>
                <span className="font-medium text-slate-800">{dlg?.kind === "np" ? dlg.user.name : ""}</span> bisa masuk
                memakai NP ini atau email. Kosongkan untuk menghapus NP.
              </DialogDescription>
            </DialogHeader>
            <div>
              <Label htmlFor="usr-newnp" className="mb-1 block text-xs">NP</Label>
              <Input id="usr-newnp" value={newNp} maxLength={30} autoComplete="off" onChange={(e) => setNewNp(e.target.value)} />
            </div>
            <Notice message={dlg?.kind === "np" ? modalError : null} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDlg(null)} disabled={pending}>Batal</Button>
              <Button type="submit" disabled={pending} className="bg-brand-600 hover:bg-brand-700 text-white">
                {pending ? "Menyimpan…" : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dlg?.kind === "deactivate"} onOpenChange={(o) => !o && !pending && setDlg(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nonaktifkan user?</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-slate-800">{dlg?.kind === "deactivate" ? dlg.user.name : ""}</span> tidak
              bisa lagi masuk, dan sesi yang sedang berjalan langsung ditolak. Data tidak dihapus dan akun bisa
              diaktifkan kembali.
            </DialogDescription>
          </DialogHeader>
          <Notice message={dlg?.kind === "deactivate" ? modalError : null} tone="error" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(null)} disabled={pending}>Batal</Button>
            <Button
              disabled={pending}
              onClick={() => dlg?.kind === "deactivate" && run(() => setUserActiveAction(dlg.user.id, false), `${dlg.user.name} dinonaktifkan.`)}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {pending ? "Memproses…" : "Nonaktifkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dlg?.kind === "mail"} onOpenChange={(o) => !o && !pending && setDlg(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{dlg?.kind === "mail" && dlg.user.pending ? "Kirim ulang undangan?" : "Kirim tautan reset password?"}</DialogTitle>
            <DialogDescription>
              Email berisi tautan sekali pakai dikirim ke <span className="font-medium text-slate-800">{dlg?.kind === "mail" ? dlg.user.name : ""}</span>.
              Anda tidak melihat atau mengetahui password. Tautan sebelumnya menjadi tidak berlaku, dan pengiriman
              berikutnya ke user yang sama baru bisa setelah 5 menit.
            </DialogDescription>
          </DialogHeader>
          <Notice message={dlg?.kind === "mail" ? modalError : null} tone="error" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(null)} disabled={pending}>Batal</Button>
            <Button
              disabled={pending}
              onClick={() => dlg?.kind === "mail" && run(() => sendUserAccessEmailAction(dlg.user.id), `Email dikirim ke ${dlg.user.name}.`)}
              className="bg-brand-600 hover:bg-brand-700 text-white"
            >
              {pending ? "Mengirim…" : "Kirim email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
