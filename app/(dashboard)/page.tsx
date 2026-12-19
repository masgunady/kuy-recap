"use client";

import { useState, useTransition } from "react";
import { processCombinedCsv } from "@/app/actions/cross-action";
import type { RecapStats } from "@/lib/recap";
import { UnknownDoorsWarning } from "./unknown-doors";
import { MobileReaderPanel } from "./mobile-reader";
import { SaveToHistory, type ProcessedInput } from "./save-history";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Users,
  CheckSquare,
  Loader2,
  FileText,
  Layers,
  UploadCloud,
  MapPin,
  Clock,
  ArrowRight,
  Sparkles,
  Copy,
  ChevronDown,
} from "lucide-react";

type CombinedStatsType = RecapStats;

export default function KonsolidasiPage() {
  const [isPending, startTransition] = useTransition();
  const [stats, setStats] = useState<CombinedStatsType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canManageDevices, setCanManageDevices] = useState(false);
  const [lineNames, setLineNames] = useState<string[]>([]);

  const [fileFr, setFileFr] = useState<File | null>(null);
  const [fileBiostar, setFileBiostar] = useState<File | null>(null);

  // STATE BARU UNTUK RENTANG WAKTU (Default Seharian Penuh)
  const [startTime, setStartTime] = useState<string>("00:00");
  const [endTime, setEndTime] = useState<string>("23:59");

  // Opsional: isi keduanya untuk rentang lintas tanggal (shift malam). Kosong = hanya jam, semua tanggal di CSV.
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  // Line untuk perangkat bergerak pada rekap ini ("" = bawaan master).
  const [mobileLine, setMobileLine] = useState<string>("");

  const [activeRangeLabel, setActiveRangeLabel] = useState<string>("");
  // Berkas dan rentang yang menghasilkan `stats`, dipakai tombol "Simpan ke history".
  const [processed, setProcessed] = useState<ProcessedInput | null>(null);

  const fmtDate = (d: string) => d.split("-").reverse().join("/");
  const rangeLabel =
    startDate && endDate
      ? `${fmtDate(startDate)} ${startTime} s/d ${fmtDate(endDate)} ${endTime}`
      : `${startTime} s/d ${endTime}`;

  const handleProcess = (mobileOverride?: string) => {
    if (!fileFr || !fileBiostar) return;
    const mobile = typeof mobileOverride === "string" ? mobileOverride : mobileLine;

    const formData = new FormData();
    formData.append("fileFr", fileFr);
    formData.append("fileBiostar", fileBiostar);
    formData.append("startTime", startTime);
    formData.append("endTime", endTime);
    formData.append("startDate", startDate);
    formData.append("endDate", endDate);
    formData.append("mobileLine", mobile);

    setErrorMessage(null);
    startTransition(async () => {
      try {
        const result = await processCombinedCsv(formData);

        if (result.success) {
          setStats(result.stats);
          setCanManageDevices(result.canManageDevices);
          setLineNames(result.lineNames);
          setMobileLine(mobile);
          setActiveRangeLabel(rangeLabel);
          setProcessed({
            fileFr,
            fileBiostar,
            startTime,
            endTime,
            startDate,
            endDate,
            mobileLine: mobile,
            dataDates: result.dataDates,
          });
        } else {
          setErrorMessage(result.error);
        }
      } catch (error) {
        console.error("Gagal memproses file gabungan", error);
        setErrorMessage(
          "Gagal menghubungi server. Jika file sangat besar, coba kecilkan rentang data.",
        );
      }
    });
  };

  return (
    <main className="flex-1 space-y-6 md:space-y-8 p-4 md:p-8 pt-6 w-full max-w-7xl mx-auto overflow-x-hidden">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
          Ri<span className="text-sky-500">Cap</span> (Cross-System)
        </h2>
      </div>

      <div className="grid gap-6 md:grid-cols-2 w-full">
        {/* INPUT FILE FR */}
        <Card className="border-sky-100 shadow-sm w-full h-fit">
          <CardHeader className="pb-4">
            <CardTitle className="text-base md:text-lg flex items-center gap-2">
              <span className="bg-cyan-100 text-cyan-700 px-2 py-1 rounded text-xs">
                Mesin 1
              </span>
              Data Absensi FR
            </CardTitle>
            {fileFr ? (
              <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground bg-sky-50 p-2 rounded-md border border-sky-100">
                <FileText className="h-4 w-4 text-sky-500" />
                <span className="truncate flex-1 font-medium text-slate-700">
                  {fileFr.name}
                </span>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-1">
                Belum ada file FR
              </p>
            )}
          </CardHeader>
          <CardContent>
            <div className="group relative flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-sky-200 p-6 transition-colors hover:bg-sky-50/50 w-full min-h-[120px] text-center overflow-hidden">
              <div className="flex flex-col items-center justify-center pointer-events-none z-10">
                <UploadCloud className="mb-2 h-6 w-6 text-sky-400 group-hover:scale-110 transition-transform duration-200" />
                <p className="text-xs font-medium text-sky-600">
                  Klik / Drop file FR (.csv)
                </p>
              </div>
              <Input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  setFileFr(e.target.files?.[0] || null);
                  setMobileLine("");
                }}
                disabled={isPending}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-20 file:cursor-pointer"
              />
            </div>
          </CardContent>
        </Card>

        {/* INPUT FILE BIOSTAR */}
        <Card className="border-sky-100 shadow-sm w-full h-fit">
          <CardHeader className="pb-4">
            <CardTitle className="text-base md:text-lg flex items-center gap-2">
              <span className="bg-teal-100 text-teal-700 px-2 py-1 rounded text-xs">
                Mesin 2
              </span>
              Data Absensi Biostar
            </CardTitle>
            {fileBiostar ? (
              <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground bg-sky-50 p-2 rounded-md border border-sky-100">
                <FileText className="h-4 w-4 text-sky-500" />
                <span className="truncate flex-1 font-medium text-slate-700">
                  {fileBiostar.name}
                </span>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-1">
                Belum ada file Biostar
              </p>
            )}
          </CardHeader>
          <CardContent>
            <div className="group relative flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-sky-200 p-6 transition-colors hover:bg-sky-50/50 w-full min-h-[120px] text-center overflow-hidden">
              <div className="flex flex-col items-center justify-center pointer-events-none z-10">
                <UploadCloud className="mb-2 h-6 w-6 text-sky-400 group-hover:scale-110 transition-transform duration-200" />
                <p className="text-xs font-medium text-sky-600">
                  Klik / Drop file Biostar (.csv)
                </p>
              </div>
              <Input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  setFileBiostar(e.target.files?.[0] || null);
                  setMobileLine("");
                }}
                disabled={isPending}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-20 file:cursor-pointer"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* RENTANG WAKTU KUSTOM & TOMBOL PROSES */}
      <div className="relative flex flex-col items-center w-full my-6 p-6 bg-slate-50 border border-sky-100 rounded-xl shadow-sm">
        <span className="h-6 absolute right-[-4] top-[-4] flex items-center gap-1 bg-violet-100 text-violet-600 border border-violet-200 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
          <Sparkles className="h-3 w-3" />
          New Feature
        </span>
        <div className="w-full md:w-2/3 mb-6">
          {/* LABEL DENGAN TAG NEW FEATURE */}
          <div className="flex items-center justify-center gap-2 mb-4">
            <Label className="text-sm font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-500" />
              Tentukan Rentang Waktu Ricap
            </Label>
          </div>

          <div className="flex items-center justify-center gap-4">
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground mb-1 block text-center">
                Dari Tanggal (opsional)
              </Label>
              <Input
                type="date"
                aria-label="Tanggal mulai"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={isPending}
                className="mb-2 text-center bg-white border-sky-200 focus-visible:ring-sky-500"
              />
              <Label className="text-xs text-muted-foreground mb-1 block text-center">
                Dari Jam
              </Label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                disabled={isPending}
                className="text-center bg-white border-sky-200 focus-visible:ring-sky-500"
              />
            </div>
            <ArrowRight className="h-5 w-5 text-slate-400 mt-14" />
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground mb-1 block text-center">
                Sampai Tanggal (opsional)
              </Label>
              <Input
                type="date"
                aria-label="Tanggal akhir"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={isPending}
                className="mb-2 text-center bg-white border-sky-200 focus-visible:ring-sky-500"
              />
              <Label className="text-xs text-muted-foreground mb-1 block text-center">
                Sampai Jam
              </Label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                disabled={isPending}
                className="text-center bg-white border-sky-200 focus-visible:ring-sky-500"
              />
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Kosongkan tanggal untuk memakai jam saja (semua tanggal di CSV; jam mulai lebih besar dari jam akhir dianggap
            shift malam). Untuk shift malam yang jelas tanggalnya, isi kedua tanggal, misalnya 19/12/2026 22:00 s/d
            20/12/2026 02:00.
          </p>
        </div>

        <Button
          onClick={() => handleProcess()}
          disabled={
            !fileFr || !fileBiostar || !startTime || !endTime || isPending
          }
          size="lg"
          className="bg-sky-600 hover:bg-sky-700 text-white w-full md:w-1/3 shadow-md h-12 text-md transition-all"
        >
          {isPending ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Menyatukan Data...
            </>
          ) : (
            <>
              <Layers className="mr-2 h-5 w-5" />
              Proses Rekap Waktu
            </>
          )}
        </Button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {/* AREA HASIL REKAPITULASI */}
      {stats && (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 mt-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
          {processed && (
            <div className="flex justify-end sm:col-span-2">
              <SaveToHistory processed={processed} />
            </div>
          )}

          <UnknownDoorsWarning
            doors={stats.unknownDoors}
            canManage={canManageDevices}
            busy={isPending}
            onAdded={() => handleProcess()}
          />

          <MobileReaderPanel
            key={mobileLine}
            usage={stats.mobileUsage}
            lineNames={lineNames}
            applied={mobileLine}
            busy={isPending}
            onApply={(line) => handleProcess(line)}
          />

          {/* CARD 1: TOTAL SELURUH KARYAWAN */}
          <Card className="bg-cyan-500 text-white shadow-sm w-full">
            <CardHeader className="pb-2 border-b border-cyan-400/30">
              <CardTitle className="text-sm font-semibold uppercase flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Total Pegawai In/Masuk
                </span>
                <span className="text-[10px] bg-cyan-700 px-2 py-1 rounded opacity-90 border border-cyan-600">
                  {activeRangeLabel}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="text-4xl font-bold mb-4">
                {stats.totalHadir.toLocaleString()}{" "}
                <span className="text-sm font-normal opacity-75">Orang</span>
              </div>
              <div className={`grid gap-4 bg-cyan-600/50 p-3 rounded-lg text-sm ${stats.hadirBelumDitentukan > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
                <div>
                  <div className="opacity-75 mb-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> Jakarta
                  </div>
                  <div className="font-bold text-xl">
                    {stats.hadirJakarta.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="opacity-75 mb-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> Karawang
                  </div>
                  <div className="font-bold text-xl">
                    {stats.hadirKarawang.toLocaleString()}
                  </div>
                </div>
                {stats.hadirBelumDitentukan > 0 && (
                  <div>
                    <div className="opacity-75 mb-1 flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> Belum ditentukan
                    </div>
                    <div className="font-bold text-xl">
                      {stats.hadirBelumDitentukan.toLocaleString()}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* CARD 2: TOTAL DIVISI PENGAMANAN */}
          <Card className="bg-teal-500 text-white shadow-sm w-full">
            <CardHeader className="pb-2 border-b border-teal-400/30">
              <CardTitle className="text-sm font-semibold uppercase flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <CheckSquare className="h-4 w-4" />
                  Divisi Pengamanan
                </span>
                <span className="text-[10px] bg-teal-700 px-2 py-1 rounded opacity-90 border border-teal-600">
                  {activeRangeLabel}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="text-4xl font-bold mb-4">
                {stats.totalSecurity.toLocaleString()}{" "}
                <span className="text-sm font-normal opacity-75">Personil</span>
              </div>
              <div className={`grid gap-4 bg-teal-600/50 p-3 rounded-lg text-sm ${stats.securityBelumDitentukan > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
                <div>
                  <div className="opacity-75 mb-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> Jakarta
                  </div>
                  <div className="font-bold text-xl">
                    {stats.securityJakarta.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="opacity-75 mb-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> Karawang
                  </div>
                  <div className="font-bold text-xl">
                    {stats.securityKarawang.toLocaleString()}
                  </div>
                </div>
                {stats.securityBelumDitentukan > 0 && (
                  <div>
                    <div className="opacity-75 mb-1 flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> Belum ditentukan
                    </div>
                    <div className="font-bold text-xl">
                      {stats.securityBelumDitentukan.toLocaleString()}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* TABEL REKAP PER-LINE */}
          <Card className="border-sky-100 shadow-sm md:col-span-2 w-full overflow-hidden mt-2">
            <CardHeader className="border-b bg-slate-50/50 py-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-500" />
                Jumlah Hadir Per-Line Operasional (Waktu: {activeRangeLabel})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="w-full overflow-x-auto">
                <Table className="w-full min-w-[360px]">
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="font-semibold w-14 pl-6 text-xs md:text-sm whitespace-nowrap">
                        No
                      </TableHead>
                      <TableHead className="font-semibold text-xs md:text-sm whitespace-nowrap">
                        Area / Line
                      </TableHead>
                      <TableHead className="font-semibold text-right pr-6 text-xs md:text-sm whitespace-nowrap">
                        Jumlah Pegawai
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.lineStats.map((line, i) => (
                      <TableRow
                        key={line.lineName}
                        className={`hover:bg-sky-100/60 ${i % 2 === 0 ? "bg-white" : "bg-sky-50/70"}`}
                      >
                        <TableCell className="pl-6 text-muted-foreground text-xs md:text-sm">
                          {i + 1}
                        </TableCell>
                        <TableCell className="min-w-[160px] py-2.5">
                          <div className="font-medium text-slate-700 text-xs md:text-sm whitespace-nowrap">
                            {line.lineName}
                          </div>
                        </TableCell>
                        <TableCell className="text-right pr-6 text-sky-600 font-bold text-sm md:text-base tabular-nums">
                          {line.total.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="bg-slate-50">
                    <TableRow>
                      <TableCell />
                      <TableCell className="font-semibold text-slate-700 text-xs md:text-sm">
                        Total
                      </TableCell>
                      <TableCell className="text-right pr-6 font-bold text-slate-800 text-sm md:text-base tabular-nums">
                        {stats.totalHadir.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* PANEL: ABSEN DI LEBIH DARI SATU LINE */}
          {stats.multiLine.length > 0 && (
            <Card
              id="multi-line"
              className="border-sky-100 shadow-sm md:col-span-2 w-full overflow-hidden"
            >
              <CardHeader className="border-b bg-slate-50/50 py-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Copy className="h-4 w-4 text-sky-500" />
                  Absen di Lebih dari Satu Line ({stats.multiLine.length} orang)
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Pegawai berikut tercatat masuk di lebih dari satu Line. Agar
                  tidak terhitung ganda, setiap pegawai hanya dihitung pada Line
                  tempat absen masuk terakhirnya.
                </p>
              </CardHeader>
              <CardContent className="p-0 divide-y max-h-[500px] overflow-auto">
                {stats.multiLine.map((p, idx) => (
                  <details
                    key={p.nik}
                    className={`group px-6 open:pb-2 ${idx % 2 === 0 ? "bg-white" : "bg-sky-50/70"}`}
                  >
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-xs md:text-sm">
                      <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
                      <span className="font-mono text-muted-foreground">
                        {p.nik}
                      </span>
                      <span className="font-medium text-slate-700 truncate">
                        {p.name || "-"}
                      </span>
                      {p.isSecurity && (
                        <span className="rounded bg-teal-100 px-1.5 text-[10px] font-semibold text-teal-700">
                          Pengamanan
                        </span>
                      )}
                      <span className="ml-auto whitespace-nowrap rounded bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                        Dihitung: {p.finalLine}
                      </span>
                    </summary>
                    <Table className="mt-2 min-w-[420px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-xs">Waktu</TableHead>
                          <TableHead className="text-xs">Perangkat</TableHead>
                          <TableHead className="text-xs">Lokasi</TableHead>
                          <TableHead className="text-xs">Line</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {p.taps.map((t, i) => {
                          const isFinal = i === p.taps.length - 1;
                          return (
                            <TableRow
                              key={i}
                              className={isFinal ? "bg-sky-50 font-semibold" : ""}
                            >
                              <TableCell className="text-xs whitespace-nowrap">
                                {t.time}
                              </TableCell>
                              <TableCell className="text-xs">{t.source}</TableCell>
                              <TableCell className="text-xs">{t.door}</TableCell>
                              <TableCell className="text-xs whitespace-nowrap">
                                {t.lineName}
                                {isFinal && " ✓"}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </details>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
