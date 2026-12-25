import { chromium, devices } from "@playwright/test";
const b = await chromium.launch();
for (const [name, opts] of [["phone", devices["Pixel 7"]], ["desktop", { viewport: { width: 1280, height: 800 } }]]) {
  const p = await (await b.newContext(opts)).newPage();
  await p.goto("http://127.0.0.1:3000/kitchens?max=1100");
  await p.locator("#kitchen-filters").screenshot({ path: `/tmp/claude-0/s/567163519760/scratchpad/price-${name}.png` });
}
await b.close();
