"use client";

import { useState, useTransition } from "react";
import { processCombinedCsv } from "@/app/actions/cross-action";
import type { RecapStats } from "@/lib/recap";
import { UnknownDoorsWarning } from "./unknown-doors";
import { MobileReaderPanel } from "./mobile-reader";
import { SkippedRowsWarning } from "./skipped-rows";
import type { SkippedRows } from "@/lib/recap-meta";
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
  ShieldCheck,
  Loader2,
  FileText,
  Layers,
  UploadCloud,
  MapPin,
  Clock,
  ArrowRight,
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
  const [skippedRows, setSkippedRows] = useState<SkippedRows>({ fr: 0, biostar: 0 });

  const [fileFr, setFileFr] = useState<File | null>(null);
  const [fileBiostar, setFileBiostar] = useState<File | null>(null);

  // STATE BARU UNTUK RENTANG WAKTU (Default Seharian Penuh)
  const [startTime, setStartTime] = useState<string>("00:00");
  const [endTime, setEndTime] = useState<string>("23:59");

  // Line untuk perangkat bergerak pada rekap ini ("" = bawaan master).
  const [mobileLine, setMobileLine] = useState<string>("");

  const [activeRangeLabel, setActiveRangeLabel] = useState<string>("");
  // Berkas dan rentang yang menghasilkan `stats`, dipakai tombol "Simpan ke history".
  const [processed, setProcessed] = useState<ProcessedInput | null>(null);

  // Ganti berkas = hasil lama tidak berlaku lagi: kosongkan hasil dan pilihan Line Reader Mobile,
  // supaya popup tidak muncul dari hasil berkas sebelumnya.
  const resetResult = () => {
    setStats(null);
    setProcessed(null);
    setErrorMessage(null);
    setMobileLine("");
  };

  const rangeLabel = `${startTime} s/d ${endTime}`;

  const handleProcess = (mobileOverride?: string) => {
    if (!fileFr || !fileBiostar) return;
    const mobile = typeof mobileOverride === "string" ? mobileOverride : mobileLine;

    const formData = new FormData();
    formData.append("fileFr", fileFr);
    formData.append("fileBiostar", fileBiostar);
    formData.append("startTime", startTime);
    formData.append("endTime", endTime);
    formData.append("mobileLine", mobile);

    setErrorMessage(null);
    startTransition(async () => {
      try {
        const result = await processCombinedCsv(formData);

        if (result.success) {
          setStats(result.stats);
          setCanManageDevices(result.canManageDevices);
          setLineNames(result.lineNames);
          setSkippedRows(result.skippedRows);
          setMobileLine(mobile);
          setActiveRangeLabel(rangeLabel);
          setProcessed({
            fileFr,
            fileBiostar,
            startTime,
            endTime,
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
    <main className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-6 overflow-x-hidden px-6 py-8">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-[28px] font-bold leading-9 tracking-tight text-brand-900">
          <span className="text-brand-600">RiCap</span> (Cross-System)
        </h2>
      </div>

      <div className="grid w-full items-stretch gap-6 md:grid-cols-2">
        {/* INPUT FILE FR */}
        <Card className="h-full gap-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
          <CardHeader className="gap-3 px-0">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-brand-900">
              <span className="rounded-sm bg-[#E1E0FF] px-2 py-1 text-xs font-semibold text-brand-900">
                Mesin 1
              </span>
              Data Absensi FR
            </CardTitle>
            {fileFr ? (
              <div className="flex items-center gap-2 rounded-[10px] border border-line bg-surface-low px-4 py-2.5 text-sm">
                <FileText className="h-[18px] w-[18px] shrink-0 text-brand-600" />
                <span className="flex-1 truncate font-mono text-[13px] font-medium text-brand-900">
                  {fileFr.name}
                </span>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                Belum ada file FR
              </p>
            )}
          </CardHeader>
          <CardContent className="flex flex-1 flex-col px-0">
            <div className="group relative flex min-h-[120px] w-full flex-1 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-brand-300 bg-surface-low p-6 text-center transition-colors hover:border-brand-600 hover:bg-[#E1E0FF]">
              <div className="flex flex-col items-center justify-center pointer-events-none z-10">
                <UploadCloud className="mb-1 h-[26px] w-[26px] text-brand-600 group-hover:scale-110 transition-transform duration-200" />
                <p className="text-xs font-semibold text-brand-700">
                  Klik / Drop file FR (.csv)
                </p>
              </div>
              <Input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  setFileFr(e.target.files?.[0] || null);
                  resetResult();
                }}
                disabled={isPending}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-20 file:cursor-pointer"
              />
            </div>
          </CardContent>
        </Card>

        {/* INPUT FILE BIOSTAR */}
        <Card className="h-full gap-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
          <CardHeader className="gap-3 px-0">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-brand-900">
              <span className="rounded-sm bg-[#F5EBFF] px-2 py-1 text-xs font-semibold text-[#39194D]">
                Mesin 2
              </span>
              Data Absensi Biostar
            </CardTitle>
            {fileBiostar ? (
              <div className="flex items-center gap-2 rounded-[10px] border border-line bg-surface-low px-4 py-2.5 text-sm">
                <FileText className="h-[18px] w-[18px] shrink-0 text-ungu-800" />
                <span className="flex-1 truncate font-mono text-[13px] font-medium text-brand-900">
                  {fileBiostar.name}
                </span>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                Belum ada file Biostar
              </p>
            )}
          </CardHeader>
          <CardContent className="flex flex-1 flex-col px-0">
            <div className="group relative flex min-h-[120px] w-full flex-1 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-ungu-200 bg-[#F5EBFF]/40 p-6 text-center transition-colors hover:border-ungu-800 hover:bg-[#F5EBFF]">
              <div className="flex flex-col items-center justify-center pointer-events-none z-10">
                <UploadCloud className="mb-1 h-[26px] w-[26px] text-ungu-800 group-hover:scale-110 transition-transform duration-200" />
                <p className="text-xs font-semibold text-ungu-800">
                  Klik / Drop file Biostar (.csv)
                </p>
              </div>
              <Input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  setFileBiostar(e.target.files?.[0] || null);
                  resetResult();
                }}
                disabled={isPending}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-20 file:cursor-pointer"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* RENTANG WAKTU KUSTOM & TOMBOL PROSES */}
      <div className="relative flex w-full flex-col items-center rounded-2xl border border-line bg-white p-6 shadow-sm">
        <div className="w-full md:w-2/3 mb-6">
          {/* LABEL RENTANG WAKTU */}
          <div className="flex items-center justify-center gap-2 mb-4">
            <Label className="flex items-center gap-2 text-base font-semibold text-brand-900">
              <Clock className="h-5 w-5 text-brand-600" />
              Tentukan Rentang Waktu Ricap
            </Label>
          </div>

          <div className="flex items-center justify-center gap-4">
            <div className="flex-1">
              <Label className="text-xs font-semibold text-ink-soft mb-1 block text-center">
                Dari Jam
              </Label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                disabled={isPending}
                className="rounded-[10px] border-line bg-white text-center font-mono text-[13px] font-medium tabular-nums text-brand-900 focus-visible:border-brand-600 focus-visible:ring-[#E1E0FF]"
              />
            </div>
            <ArrowRight className="mt-5 h-5 w-5 text-ink-soft" />
            <div className="flex-1">
              <Label className="text-xs font-semibold text-ink-soft mb-1 block text-center">
                Sampai Jam
              </Label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                disabled={isPending}
                className="rounded-[10px] border-line bg-white text-center font-mono text-[13px] font-medium tabular-nums text-brand-900 focus-visible:border-brand-600 focus-visible:ring-[#E1E0FF]"
              />
            </div>
          </div>
          {startTime > endTime && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Shift malam: {startTime} sampai {endTime} hari berikutnya (melewati tengah malam).
            </p>
          )}
        </div>

        <Button
          onClick={() => handleProcess()}
          disabled={
            !fileFr || !fileBiostar || !startTime || !endTime || isPending
          }
          size="lg"
          className="h-11 w-full rounded-[10px] bg-brand-600 px-8 text-sm font-semibold text-white transition-colors hover:bg-brand-800 active:bg-brand-900 md:w-auto"
        >
          {isPending ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Menyatukan Data...
            </>
          ) : (
            <>
              <Layers className="mr-2 h-[18px] w-[18px]" />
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
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 animate-in fade-in slide-in-from-bottom-4 duration-500">
          {processed && (
            <div className="flex justify-end sm:col-span-2">
              <SaveToHistory processed={processed} />
            </div>
          )}

          <SkippedRowsWarning skipped={skippedRows} />

          <UnknownDoorsWarning
            doors={stats.unknownDoors}
            canManage={canManageDevices}
            busy={isPending}
            onAdded={() => handleProcess()}
          />

          <MobileReaderPanel
            key={`${mobileLine}|${stats.mobileUsage.map((u) => u.doorName).join(",")}`}
            usage={stats.mobileUsage}
            lineNames={lineNames}
            applied={mobileLine}
            busy={isPending}
            onApply={(line) => handleProcess(line)}
          />

          {/* CARD 1: TOTAL SELURUH KARYAWAN */}
          <Card className="h-full justify-between gap-6 rounded-2xl border border-brand-600/20 bg-brand-300 p-6 text-brand-900 shadow-sm">
            <CardHeader className="px-0">
              <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
                <span className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-brand-800" />
                  Total Pegawai In/Masuk
                </span>
                <span className="rounded-sm bg-brand-600 px-2 py-1 font-mono text-[13px] font-medium tabular-nums normal-case tracking-normal text-white">
                  {activeRangeLabel}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6 px-0">
              <div className="flex items-center gap-2 font-headline text-[40px] font-bold leading-[48px] tracking-tight tabular-nums">
                {stats.totalHadir.toLocaleString()}{" "}
                <span className="font-sans text-base font-semibold tracking-normal text-brand-800">Orang</span>
              </div>
              <div className={`grid gap-4 rounded-xl border border-line bg-white/80 p-4 text-sm ${stats.hadirBelumDitentukan > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
                <div>
                  <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-brand-800">
                    <MapPin className="h-4 w-4" /> Jakarta
                  </div>
                  <div className="font-headline text-xl font-semibold tabular-nums text-brand-900">
                    {stats.hadirJakarta.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-brand-800">
                    <MapPin className="h-4 w-4" /> Karawang
                  </div>
                  <div className="font-headline text-xl font-semibold tabular-nums text-brand-900">
                    {stats.hadirKarawang.toLocaleString()}
                  </div>
                </div>
                {stats.hadirBelumDitentukan > 0 && (
                  <div>
                    <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-brand-800">
                      <MapPin className="h-4 w-4" /> Belum ditentukan
                    </div>
                    <div className="font-headline text-xl font-semibold tabular-nums text-brand-900">
                      {stats.hadirBelumDitentukan.toLocaleString()}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* CARD 2: TOTAL DIVISI PENGAMANAN */}
          <Card className="h-full justify-between gap-6 rounded-2xl border border-ungu-800/20 bg-ungu-200 p-6 text-brand-900 shadow-sm">
            <CardHeader className="px-0">
              <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-ungu-800" />
                  Divisi Pengamanan
                </span>
                <span className="rounded-sm bg-ungu-800 px-2 py-1 font-mono text-[13px] font-medium tabular-nums normal-case tracking-normal text-white">
                  {activeRangeLabel}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6 px-0">
              <div className="flex items-center gap-2 font-headline text-[40px] font-bold leading-[48px] tracking-tight tabular-nums">
                {stats.totalSecurity.toLocaleString()}{" "}
                <span className="font-sans text-base font-semibold tracking-normal text-ungu-800">Personil</span>
              </div>
              <div className={`grid gap-4 rounded-xl border border-line bg-white/80 p-4 text-sm ${stats.securityBelumDitentukan > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
                <div>
                  <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-ungu-800">
                    <MapPin className="h-4 w-4" /> Jakarta
                  </div>
                  <div className="font-headline text-xl font-semibold tabular-nums text-brand-900">
                    {stats.securityJakarta.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-ungu-800">
                    <MapPin className="h-4 w-4" /> Karawang
                  </div>
                  <div className="font-headline text-xl font-semibold tabular-nums text-brand-900">
                    {stats.securityKarawang.toLocaleString()}
                  </div>
                </div>
                {stats.securityBelumDitentukan > 0 && (
                  <div>
                    <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-ungu-800">
                      <MapPin className="h-4 w-4" /> Belum ditentukan
                    </div>
                    <div className="font-headline text-xl font-semibold tabular-nums text-brand-900">
                      {stats.securityBelumDitentukan.toLocaleString()}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* TABEL REKAP PER-LINE */}
          <Card className="w-full gap-4 overflow-hidden md:col-span-2 rounded-2xl border border-line bg-white p-6 shadow-sm">
            <CardHeader className="border-b border-line px-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-brand-900">
                <Layers className="h-5 w-5 text-brand-600" />
                <span>
                  Jumlah Hadir Per-Line Operasional (Waktu:{" "}
                  <span className="font-mono text-[13px] font-medium tabular-nums text-brand-700">{activeRangeLabel}</span>)
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="w-full overflow-x-auto">
                <Table className="w-full min-w-[360px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="font-semibold w-16 pl-4 text-xs font-semibold text-ink-soft whitespace-nowrap">
                        No
                      </TableHead>
                      <TableHead className="text-xs font-semibold text-ink-soft whitespace-nowrap">
                        Area / Line
                      </TableHead>
                      <TableHead className="text-right pr-4 text-xs font-semibold text-ink-soft whitespace-nowrap">
                        Jumlah Pegawai
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.lineStats.map((line, i) => (
                      <TableRow
                        key={line.lineName}
                        className={`border-line/60 hover:bg-brand-100 ${i % 2 === 0 ? "bg-white" : "bg-brand-50"}`}
                      >
                        <TableCell className="pl-4 text-sm text-ink-soft">
                          {i + 1}
                        </TableCell>
                        <TableCell className="min-w-[160px] py-2.5">
                          <div className="whitespace-nowrap text-sm text-brand-900">
                            {line.lineName}
                          </div>
                        </TableCell>
                        <TableCell className="text-right pr-4 font-mono text-[13px] font-medium tabular-nums text-brand-600">
                          {line.total.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="border-t-2 border-line bg-surface-low">
                    <TableRow>
                      <TableCell />
                      <TableCell className="text-sm font-semibold text-brand-900">
                        Total
                      </TableCell>
                      <TableCell className="text-right pr-4 font-headline text-base font-semibold tabular-nums text-brand-900">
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
              className="w-full gap-4 overflow-hidden md:col-span-2 rounded-2xl border border-line bg-white p-6 shadow-sm"
            >
              <CardHeader className="gap-1 px-0">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-brand-900">
                  <Copy className="h-5 w-5 text-brand-800" />
                  Absen di Lebih dari Satu Line ({stats.multiLine.length} orang)
                </CardTitle>
                <p className="text-sm text-ink-soft">
                  Pegawai berikut tercatat masuk di lebih dari satu Line. Agar
                  tidak terhitung ganda, setiap pegawai hanya dihitung pada Line
                  tempat absen masuk terakhirnya.
                </p>
              </CardHeader>
              <CardContent className="max-h-[500px] divide-y divide-line/60 overflow-auto border-t border-line p-0">
                {stats.multiLine.map((p) => (
                  <details
                    key={p.nik}
                    className="group px-2 py-1 open:pb-2"
                  >
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-sm">
                      <ChevronDown className="h-[18px] w-[18px] text-ink-soft transition-transform group-open:rotate-180" />
                      <span className="font-mono text-[13px] font-medium tabular-nums text-ink-soft">
                        {p.nik}
                      </span>
                      <span className="truncate font-semibold text-brand-900">
                        {p.name || "-"}
                      </span>
                      {p.isSecurity && (
                        <span className="rounded-sm bg-[#F5EBFF] px-2 py-0.5 text-xs font-semibold text-[#39194D]">
                          Pengamanan
                        </span>
                      )}
                      <span className="ml-auto whitespace-nowrap rounded-sm bg-[#E1E0FF] px-2 py-1 text-xs font-semibold text-brand-900">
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
                              className={isFinal ? "bg-brand-50 font-semibold" : ""}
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
