"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";
import type { MobileUsage } from "@/lib/recap";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Perangkat bergerak (mis. Reader Mobile) berpindah lokasi: sebagai pengganti mesin rusak atau untuk acara.
// Line-nya dipilih per rekap. Pilihan ini tidak mengubah master device.
export function MobileReaderPanel({
  usage,
  lineNames,
  applied,
  busy,
  onApply,
}: {
  usage: MobileUsage[];
  lineNames: string[];
  applied: string;
  busy: boolean;
  onApply: (lineName: string) => void;
}) {
  const [choice, setChoice] = useState(applied);
  // Popup muncul otomatis selama Line belum ditentukan; "Nanti" menutupnya (Line mengikuti master).
  const [popupOpen, setPopupOpen] = useState(usage.length > 0 && applied === "");
  const [popupChoice, setPopupChoice] = useState("");
  if (usage.length === 0) return null;
  const taps = usage.reduce((a, u) => a + u.taps, 0);
  const people = usage.reduce((a, u) => a + u.people, 0);
  return (
    <>
    <Dialog open={popupOpen} onOpenChange={setPopupOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-violet-800">
            <Smartphone className="h-5 w-5" />
            Terdeteksi Absensi dengan READER MOBILE
          </DialogTitle>
          <DialogDescription>
            {usage.map((u) => u.doorName).join(", ")}: {taps.toLocaleString()} tap masuk, {people.toLocaleString()} orang.
            Di manakah perangkat reader mobile ini dipakai? Tentukan Line-nya agar hasil rekap jelas menghitung orangnya
            di Line pengganti tersebut. Pilihan ini hanya berlaku untuk rekap ini.
          </DialogDescription>
        </DialogHeader>
        <NativeSelect aria-label="Line lokasi reader mobile" value={popupChoice} onChange={(e) => setPopupChoice(e.target.value)} disabled={busy}>
          <option value="">Pilih Line…</option>
          {lineNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </NativeSelect>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPopupOpen(false)} disabled={busy}>Nanti</Button>
          <Button
            disabled={busy || !popupChoice}
            onClick={() => {
              setPopupOpen(false);
              onApply(popupChoice);
            }}
            className="bg-violet-600 text-white hover:bg-violet-700"
          >
            Tentukan Lokasi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <div className="rounded-lg border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900 sm:col-span-2">
      <div className="flex items-center gap-2 font-semibold">
        <Smartphone className="h-4 w-4" />
        Perangkat bergerak dipakai: {usage.map((u) => u.doorName).join(", ")}
      </div>
      <p className="mt-1 text-xs">
        {taps.toLocaleString()} tap masuk, {people.toLocaleString()} orang. Secara bawaan mereka dihitung di Line yang
        tercatat di master device. Bila alat ini dipakai sebagai pengganti mesin yang rusak, pilih Line mesin tersebut
        agar orangnya dihitung di sana. Pilihan ini hanya berlaku untuk rekap ini dan tidak mengubah master.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <NativeSelect
          wrapperClassName="w-56"
          aria-label="Line untuk perangkat bergerak"
          className="h-8 bg-white text-xs focus-visible:ring-violet-500"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          disabled={busy}
        >
          <option value="">Bawaan master</option>
          {lineNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </NativeSelect>
        <Button size="sm" disabled={busy || choice === applied} onClick={() => onApply(choice)} className="h-8 bg-violet-600 text-white hover:bg-violet-700">
          Hitung ulang
        </Button>
        {applied && <span className="text-xs">Saat ini dihitung di: <strong>{applied}</strong></span>}
      </div>
    </div>
    </>
  );
}
