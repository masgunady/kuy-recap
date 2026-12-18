// Membentuk input master rekap (peta door -> Line, Line -> Site) dari baris device. Murni, tanpa I/O.
import { doorKey } from "../door-name";
import type { Site } from "../recap";

export type DeviceRow = {
  source: "FR" | "BIOSTAR";
  doorName: string;
  doorKey: string;
  lineName: string;
  lineSite: Site;
};

export type DeviceMaster = {
  doorToLine: Record<string, string>;
  lineSites: Record<string, Site>;
};

export function buildDeviceMaster(rows: readonly DeviceRow[]): DeviceMaster {
  const doorToLine: Record<string, string> = {};
  const lineSites: Record<string, Site> = {};
  for (const r of rows) {
    // Kunci nama lengkap (sama dengan perilaku Sheets) dan kunci device (Fnnn / lokasi tanpa [nn]).
    doorToLine[doorKey(r.doorName)] = r.lineName;
    doorToLine[`${r.source}:${r.doorKey}`] = r.lineName;
    lineSites[r.lineName] = r.lineSite;
  }
  return { doorToLine, lineSites };
}
