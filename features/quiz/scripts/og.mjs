// Tạo lại ảnh xem trước link: chạy `npm run dev` ở cửa sổ khác rồi `node scripts/og.mjs`
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8787";
const cards = {
  trend: ["Bạn rành trend 2026 cỡ nào?", "Trả lời đúng, nhận phiếu liền tay"],
  custom: ["Đố bạn đúng hết!", "Trả lời đúng, nhận phiếu liền tay"],
  friends: ["Bạn bè hiểu nhau cỡ nào?", "Trả lời đúng, nhận phiếu liền tay"],
  couple: ["Yêu nhau, hiểu nhau cỡ nào?", "Trả lời đúng, nhận phiếu liền tay"],
  tet: ["Cả nhà hiểu nhau cỡ nào?", "Bản ngày Tết, có phiếu mang về"],
};
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(base);
for (const [kind, [title, line]] of Object.entries(cards)) {
  await page.evaluate(([title, line]) => {
    document.body.innerHTML = `<div style="height:630px;padding:44px;background:#ffe0d6"><div style="height:100%;border:7px solid #1f7a4d;outline:2px solid #1f7a4d;outline-offset:-20px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:26px">
      <div style="font:64px 'Itim';color:#d13a14">RIEUPHEN</div>
      <div style="font:700 96px/1.1 'Be Vietnam Pro';color:#1c1a19;max-width:980px;text-wrap:balance">${title}</div>
      <div style="font:600 34px 'Be Vietnam Pro';color:#1c1a19">${line}</div></div></div>`;
  }, [title, line]);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `public/og/${kind}.png` });
}
await browser.close();
