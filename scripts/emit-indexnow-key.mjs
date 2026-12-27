// Writes public/indexnow-key.txt from the public IndexNow key (SHIPSITE_PUBLIC_INDEXNOW_KEY).
// The key is a public identifier, not a secret (.shipsite/plan/owner-accounts.md):
// the key file is exactly what the key identifies, and IndexNow fetches it at
// that path to verify ownership.
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const key = process.env.SHIPSITE_PUBLIC_INDEXNOW_KEY;
if (!key) {
  console.log("emit-indexnow-key: SHIPSITE_PUBLIC_INDEXNOW_KEY not set; no key file written.");
  process.exit(0);
}
mkdirSync(path.join(process.cwd(), "public"), { recursive: true });
writeFileSync(path.join(process.cwd(), "public", "indexnow-key.txt"), `${key.trim()}\n`);
console.log(`emit-indexnow-key: public/indexnow-key.txt written (${key.trim().length} chars).`);
