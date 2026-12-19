// Identitas login (murni): berisi "@" berarti email, selain itu NP (huruf besar).
export type LoginIdentifier = { kind: "email" | "np"; value: string };

export function parseLoginIdentifier(raw: unknown): LoginIdentifier | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  return s.includes("@") ? { kind: "email", value: s.toLowerCase() } : { kind: "np", value: s.toUpperCase() };
}
