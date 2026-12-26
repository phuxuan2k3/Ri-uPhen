// Tạo icon PNG từ public/icon.svg (iPhone và thông báo không nhận SVG): node scripts/icons.mjs
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
const svg = readFileSync("public/icon.svg", "utf8");
const browser = await chromium.launch({ channel: "chrome" });
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0;background:#1c1a19}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: `public/icon-${size}.png` });
}
await browser.close();
