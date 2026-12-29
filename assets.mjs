import { mkdirSync, copyFileSync } from "node:fs";
const from = "node_modules/pdfjs-dist/",
  dest = "jobshare/static/vendor/";
mkdirSync(dest, { recursive: true });
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"])
  copyFileSync(from + "legacy/build/" + f, dest + f);
copyFileSync(from + "LICENSE", dest + "PDFJS-LICENSE.txt");
