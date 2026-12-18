// Angka baseline ANALYZE.md bagian 6 (sample 16/12/2026), dipakai bersama oleh test baseline Sheets dan DB.
export const BASELINE = {
  "06:00-10:59": {
    start: "06:00", end: "10:59",
    totals: {
      totalHadir: 1822, hadirJakarta: 258, hadirKarawang: 1564,
      totalSecurity: 121, securityJakarta: 10, securityKarawang: 111,
    },
    lines: {
      "LINI A": 480, "LINI B": 228, SDM: 190, TASGANU: 159, "PITA CUKAI": 143,
      UGAM: 120, MAKO: 104, DAFASUM: 59, UTILITAS: 32, PUSYANTEK: 19,
      BML: 19, WTP: 6, LSP: 5, JAKARTA: 258,
    } as Record<string, number>,
    multiLine: ["6901", "7048", "7223"],
  },
  "00:00-23:59": {
    start: "00:00", end: "23:59",
    totals: {
      totalHadir: 1853, hadirJakarta: 268, hadirKarawang: 1585,
      totalSecurity: 128, securityJakarta: 10, securityKarawang: 118,
    },
    lines: {
      "LINI A": 482, "LINI B": 229, SDM: 192, TASGANU: 159, "PITA CUKAI": 143,
      UGAM: 120, MAKO: 111, DAFASUM: 68, UTILITAS: 32, PUSYANTEK: 19,
      BML: 19, WTP: 6, LSP: 5, JAKARTA: 268,
    } as Record<string, number>,
    multiLine: null as string[] | null,
  },
};
