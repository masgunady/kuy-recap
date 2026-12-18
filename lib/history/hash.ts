// Hash file untuk deteksi CSV duplikat (server). sha256(sha256(FR) + sha256(Biostar)).
import { createHash } from "node:crypto";

const sha = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

export function hashCsvPair(fr: string | Uint8Array, biostar: string | Uint8Array): string {
  return sha(sha(fr) + sha(biostar));
}
