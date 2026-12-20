// Self-contained review copy. The source reference is never embedded.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const files = {};
for (const id of ["day", "night", "breach", "dark", "start", "wall", "floor"]) {
  for (const type of ["2d", "3d"]) {
    const path = "shots/" + type + "-" + id + ".png";
    const bytes = execFileSync("convert", [path, "-quality", "93", "webp:-"], {
      maxBuffer: 8000000,
    });
    files[path] = "data:image/webp;base64," + bytes.toString("base64");
  }
}
const page = readFileSync("index.html", "utf8");
const js = readFileSync("gallery.js", "utf8");
writeFileSync(
  "review.html",
  page.slice(0, page.lastIndexOf("<script>")) +
    "<script>window.embeddedShots=" +
    JSON.stringify(files) +
    ";\n" +
    js +
    "</script></body></html>",
);
