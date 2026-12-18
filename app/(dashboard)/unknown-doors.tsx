"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { addDeviceFromWarningAction, listActiveLinesAction } from "@/app/actions/device-actions";
import type { UnknownDoor } from "@/lib/recap";
import { Button } from "@/components/ui/button";

type LineOption = { id: string; name: string; site: string };

const selectClass =
  "h-8 rounded-md border border-input bg-white px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500";

function Row({
  door,
  lines,
  canManage,
  busy,
  onAdd,
}: {
  door: UnknownDoor;
  lines: LineOption[];
  canManage: boolean;
  busy: boolean;
  onAdd: (door: UnknownDoor, lineId: string) => Promise<string | null>;
}) {
  const [lineId, setLineId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setSaving(true);
    setError(null);
    const err = await onAdd(door, lineId);
    if (err) setError(err);
    setSaving(false);
  }

  return (
    <li className="space-y-1 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">{door.source}</span>
        <span className="font-medium text-slate-800 break-all">{door.doorName}</span>
        <span className="text-xs text-slate-600">
          {door.taps.toLocaleString()} tap, {door.people.toLocaleString()} orang
        </span>
        {canManage && (
          <span className="ml-auto flex items-center gap-2">
            <select
              aria-label={`Line untuk ${door.doorName}`}
              className={selectClass}
              value={lineId}
              onChange={(e) => setLineId(e.target.value)}
              disabled={saving || busy}
            >
              <option value="">Pilih Line…</option>
              {lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
            <Button size="sm" disabled={!lineId || saving || busy} onClick={add} className="h-8 bg-amber-600 text-white hover:bg-amber-700">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Tambah device"}
            </Button>
          </span>
        )}
      </div>
      {error && (
        <div role="alert" className="text-xs text-red-700">{error}</div>
      )}
    </li>
  );
}

// Peringatan door yang belum terdata. Operator hanya melihat; tombol tambah hanya untuk admin
// (server action tetap memeriksa izin sendiri).
export function UnknownDoorsWarning({
  doors,
  canManage,
  busy,
  onAdded,
}: {
  doors: UnknownDoor[];
  canManage: boolean;
  busy: boolean;
  onAdded: () => void;
}) {
  const [lines, setLines] = useState<LineOption[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    listActiveLinesAction().then((r) => {
      if (cancelled) return;
      if (r.ok) setLines(r.data ?? []);
      else setLoadError(r.error);
    });
    return () => {
      cancelled = true;
    };
  }, [canManage]);

  if (doors.length === 0) return null;

  async function add(door: UnknownDoor, lineId: string): Promise<string | null> {
    try {
      const r = await addDeviceFromWarningAction({ source: door.source, doorName: door.doorName, lineId });
      if (!r.ok) return r.error;
      onAdded();
      return null;
    } catch {
      return "Gagal menghubungi server.";
    }
  }

  const people = doors.reduce((a, d) => a + d.people, 0);
  return (
    <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 md:col-span-2">
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4" />
        {doors.length} perangkat belum terdata
      </div>
      <p className="mt-1 text-xs">
        Orang yang tap di perangkat ini dihitung di kategori &quot;Belum Terklasifikasi&quot; dan tidak masuk Jakarta
        maupun Karawang (maksimal {people.toLocaleString()} orang, satu orang bisa tap di beberapa perangkat).
        {canManage
          ? " Pilih Line lalu tambahkan; rekap dihitung ulang dari file yang sama."
          : " Minta admin menambahkan perangkat ini, lalu proses ulang rekap."}
      </p>
      {loadError && <div className="mt-1 text-xs text-red-700">{loadError}</div>}
      <ul className="mt-2 divide-y divide-amber-200">
        {doors.map((d) => (
          <Row key={`${d.source}:${d.doorName}`} door={d} lines={lines} canManage={canManage} busy={busy} onAdd={add} />
        ))}
      </ul>
    </div>
  );
}
