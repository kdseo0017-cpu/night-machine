import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await page.goto("http://localhost:8137/?live");
  await page.waitForFunction(() => typeof window.show === "function");
  for (let id of process.argv.slice(2))
    for (let type of ["2D", "3D"]) {
      const data = await page.evaluate(
        async ([type, id]) => {
          await window.show(type, id);
          return document.querySelector("canvas").toDataURL().split(",")[1];
        },
        [type, id],
      );
      writeFileSync(
        "shots/" + type.toLowerCase() + "-" + id + ".png",
        Buffer.from(data, "base64"),
      );
    }
} finally {
  await browser.close();
}
