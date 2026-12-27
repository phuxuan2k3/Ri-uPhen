// Đi một vòng tạo và làm quiz trên trình duyệt thật, quét mọi gói gửi đi, rồi xem /admin có đúng không.
// INSIGHT_KEY=... node features/insight/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [android|small|iphone]
// Chạy từng lượt một: bài này đếm số phiên tăng thêm, hai lượt cùng lúc trên một cơ sở dữ liệu sẽ đếm lẫn nhau.
// Máy chủ phải chạy với cùng khóa: npx wrangler dev --port 8791 --var INSIGHT_KEY:...
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, devices, webkit } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const KEY = process.env.INSIGHT_KEY;
assert.ok(KEY, "cần biến INSIGHT_KEY giống máy chủ đang chạy");
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const device = mode === "iphone" ? devices["iPhone 13"] : { ...devices["Pixel 5"], ...(mode === "small" && { viewport: { width: 320, height: 568 } }) };
const errors = [], packets = [], hosts = new Set();

/** track: "0" ép ghi dù đang chạy bằng máy, "test" là tắt, null là để app tự quyết. */
async function phone(track = "0", init) {
  const context = await browser.newContext({ ...device, locale: "vi-VN" });
  // Chép nội dung gói ngay lúc gọi sendBeacon vào localStorage rồi đọc sau, vì trình duyệt không cho xem gói gửi lúc rời trang
  await context.addInitScript((track) => {
    try { if (track !== null && localStorage.getItem("insight:off") === null) localStorage.setItem("insight:off", track); } catch { /* trang trống */ }
    const texts = new WeakMap(), Real = Blob;
    window.Blob = function (parts, options) { const b = new Real(parts, options); if (typeof parts?.[0] === "string") texts.set(b, parts.join("")); return b; };
    window.Blob.prototype = Real.prototype;
    const real = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => { localStorage.setItem("test:goi", JSON.stringify([...JSON.parse(localStorage.getItem("test:goi") ?? "[]"), { url: String(url), text: texts.get(data) ?? String(data) }])); return real(url, data); };
  }, track);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("request", (r) => { if (/^http/.test(r.url())) hosts.add(new URL(r.url()).origin); });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  return page;
}
async function look(page, name) {
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, `${name}: tràn ngang ${overflow}px`);
  const small = await page.evaluate(() => [
    ...[...document.querySelectorAll("button, a, summary, select, label:has(input)")].filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height < 43.5 && !el.matches(".sr-only, [aria-hidden=true]"); }),
    ...[...document.querySelectorAll("input, select")].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16),
  ].map((el) => el.outerHTML.slice(0, 90)));
  assert.deepEqual(small, [], `${name}: vùng chạm hoặc chữ quá nhỏ`);
  const faint = await page.evaluate(() => {
    const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
    const lum = (c) => [0, 1, 2].map((i) => { const v = c[i] / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return [...document.querySelectorAll("main *, header *, footer *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.offsetParent).map((el) => {
      let box = el; while (box && !rgb(getComputedStyle(box).backgroundColor)[3]) box = box.parentElement;
      const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(rgb(getComputedStyle(box ?? document.body).backgroundColor))].sort((x, y) => y - x);
      return [((a + 0.05) / (b + 0.05)).toFixed(2), el.textContent.slice(0, 30)];
    }).filter(([r]) => r < 4.5);
  });
  assert.deepEqual(faint, [], `${name}: chữ khó đọc`);
  // Trang /admin có thể dài cả chục nghìn điểm ảnh, chụp hết thì máy bận sẽ quá giờ
  if (shots) await page.screenshot({ path: `${shots}/${mode}-${name}.png`, fullPage: await page.evaluate(() => document.documentElement.scrollHeight < 6000) });
}
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });
/** Rời trang như người thật: trình duyệt bắn pagehide và gói cuối được gửi. */
const leave = async (page) => {
  await page.goto("about:blank");
  await page.waitForTimeout(600);
  await page.goto(`${base}/manifest.webmanifest`); // trang không chạy app, chỉ để đọc các gói đã chép
  packets.push(...await page.evaluate(() => { const all = JSON.parse(localStorage.getItem("test:goi") ?? "[]"); localStorage.removeItem("test:goi"); return all; }));
};
const option = (page, n) => page.locator("main button[aria-pressed]").nth(n);
const tally = async () => {
  const res = await fetch(`${base}/api/insight/report`, { headers: { "X-Owner-Token": KEY } });
  assert.equal(res.status, 200, "khóa thử phải đúng với máy chủ");
  const { today, days } = await res.json();
  const sums = {};
  for (const [, , mark, n] of days[today]) sums[mark] = (sums[mark] ?? 0) + n;
  return sums;
};

try {
  const before = await tally();
  const SECRETS = ["Bống Bí Mật", "Tèo Kín Tiếng", "Mình giấu gì dưới gầm giường", "Cãi câu này nha", "Rau má bí mật"];

  // Người tạo: sửa một câu, lấy link, copy
  const owner = await phone();
  await owner.goto(base);
  await owner.getByLabel("Hôm nay bạn là").fill("Bống Bí Mật");
  await button(owner, /Mở Rieuphen/).click();
  await button(owner, /Bạn thân/).click();
  await owner.getByLabel("Nội dung câu hỏi").fill("Mình giấu gì dưới gầm giường");
  await owner.getByLabel("Đáp án 1", { exact: true }).fill("Rau má bí mật");
  const total = Number((await owner.getByText(/^Câu 1\//).innerText()).split("/")[1]);
  await option(owner, 0).click();
  await button(owner, "Sau", true).click();
  for (let i = 2; i <= total; i++) { await owner.getByText(`Câu ${i}/${total}`).waitFor(); await owner.waitForTimeout(400); await option(owner, 0).click(); }
  await button(owner, "Lấy link chia sẻ").click();
  const link = await owner.getByLabel("Link quiz").inputValue();
  const id = link.split("/").pop(), token = new URL(owner.url()).hash.slice(1);
  assert.ok(id.length === 8 && token.length === 32);
  await button(owner, "Copy link").click();
  await leave(owner);

  // Người chơi: làm hết, bình luận, nhận phiếu, tạo quiz của mình
  const player = await phone();
  await player.goto(link);
  await player.getByLabel("Biệt danh của bạn").fill("Tèo Kín Tiếng");
  await button(player, "Bắt đầu").click();
  for (let i = 1; i <= total; i++) {
    await player.getByText(`Câu ${i}/${total}`).waitFor();
    await player.waitForTimeout(400);
    if (i === 2) await player.getByLabel("Bình luận câu 2").fill("Cãi câu này nha");
    await option(player, 0).tap();
  }
  await player.getByRole("img", { name: /Phiếu điểm/ }).waitFor();
  await player.reload(); // tải lại giữa chừng vẫn là một phiên
  await player.getByRole("link", { name: "Tạo quiz của bạn" }).click();
  await button(player, /Đố trend/).click();
  for (let i = 0; i < 6; i++) { // lật hết sáu thẻ có sẵn đáp án
    await player.getByRole("button", { name: i < 5 ? "Sau" : "Xong", exact: true }).click();
    await player.waitForTimeout(350);
  }
  await button(player, "Lấy link chia sẻ").click();
  const second = (await player.getByLabel("Link quiz").inputValue()).split("/").pop();
  await leave(player);

  // Người bỏ dở: thoát ở câu 3, chạm hụt vào câu hỏi, chạm dồn; gặp một lỗi JavaScript có chữ riêng tư
  const quitter = await phone();
  await quitter.goto(link);
  await quitter.getByLabel("Biệt danh của bạn").fill("Tèo Kín Tiếng");
  await button(quitter, "Bắt đầu").click();
  for (const i of [1, 2]) { await quitter.getByText(`Câu ${i}/${total}`).waitFor(); await quitter.waitForTimeout(400); await option(quitter, 0).tap(); }
  await quitter.getByText(`Câu 3/${total}`).waitFor();
  await quitter.waitForTimeout(400);
  for (let i = 0; i < 3; i++) await quitter.locator("[data-card] h2").click({ delay: 20 });
  const known = errors.length;
  await quitter.evaluate(() => { setTimeout(() => { throw new TypeError("Bống Bí Mật hỏng rồi"); }); });
  await quitter.waitForTimeout(300);
  errors.splice(known); // lỗi cố ý
  await leave(quitter);

  // Mở link rồi thoát ngay, không chạm gì
  const bored = await phone();
  await bored.goto(link);
  await bored.getByLabel("Biệt danh của bạn").waitFor();
  await leave(bored);

  // ----- Quét mọi gói -----
  assert.ok(packets.length >= 4, `phải có gói gửi đi, đang có ${packets.length}`);
  const bySession = new Map();
  for (const { url, text } of packets) {
    assert.equal(url, "/api/insight/steps");
    assert.ok(text.length <= 8 * 1024, `gói ${text.length} byte`);
    for (const secret of [...SECRETS, id, second, token, "http", "localhost", "hỏng rồi", KEY]) assert.ok(!text.includes(secret), `gói có "${secret}": ${text}`);
    const data = JSON.parse(text);
    assert.deepEqual(Object.keys(data).sort(), ["age", "back", "days", "first", "id", "load", "net", "os", "place", "steps", "theme", "visit", "width"], "gói có trường lạ");
    assert.ok(!/[^\x20-\x7e]/.test(text), `gói chỉ được có mã không dấu: ${text}`);
    bySession.set(data.id, (bySession.get(data.id) ?? 0) + 1);
  }
  assert.equal(bySession.size, 4, "bốn người là bốn phiên, tải lại trang không thành phiên mới");
  assert.deepEqual([...hosts], [new URL(base).origin], "không được gọi bên thứ ba");
  console.log(`${bySession.size} phiên, ${packets.length} lần gửi, gói lớn nhất ${Math.max(...packets.map((p) => p.text.length))} byte`);

  // ----- Tắt ghi -----
  const quiet = async (page, why) => {
    const sent = packets.length;
    await button(page, /Mở Rieuphen/).click();
    await button(page, /Đố trend/).click();
    await page.getByText("Câu 1/6").waitFor();
    await leave(page);
    assert.equal(packets.length, sent, why);
  };
  const shy = await phone();
  await shy.goto(`${base}/privacy?theme=noel`);
  const off = shy.getByRole("switch", { name: "Đừng ghi hành vi của tôi" });
  assert.equal(await off.getAttribute("aria-checked"), "false");
  await look(shy, "rieng-tu-noel");
  await off.click();
  assert.equal(await off.getAttribute("aria-checked"), "true");
  await shy.getByRole("link", { name: "Về trang chủ" }).click();
  await quiet(shy, "bật công tắc thì không còn gói nào");
  await shy.goto(`${base}/privacy?theme=thuong`);
  assert.equal(await off.getAttribute("aria-checked"), "true", "lựa chọn phải được nhớ");
  await look(shy, "rieng-tu");
  await shy.goto("about:blank");
  for (const [track, init, why] of [
    [null, () => { Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }); Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { configurable: true, get: () => true }); }, "globalPrivacyControl"],
    [null, () => { Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }); Object.defineProperty(Navigator.prototype, "doNotTrack", { configurable: true, get: () => "1" }); }, "không theo dõi"],
    [null, () => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => true }), "chạy bằng máy"],
    ["test", undefined, "đánh dấu bài thử"],
  ]) { const page = await phone(track, init); await page.goto(base); await quiet(page, `${why} thì không gửi`); }

  // ----- /admin -----
  const after = await tally(), grew = (mark) => (after[mark] ?? 0) - (before[mark] ?? 0);
  assert.equal(grew("all"), 4);
  for (const [mark, n] of Object.entries({ "f:quiz-tao:0": 2, "f:quiz-tao:3": 2, "f:quiz-tao:4": 1, "f:quiz-lam:0": 3, "f:quiz-lam:1": 2, "f:quiz-lam:2": 2, "f:quiz-lam:3": 1, "f:quiz-lam:4": 1, "f:quiz-rut:2": 1,
    "x:/q/:id#2": 1, "x:/q/:id#-1": 1, "quick:/q/:id": 1, "v:quiz-lan": 1, "gx:quiz-gui-link": 1, "r:/q/:id#2|?": 1, "m:/q/:id#2|chu": 1 })) assert.equal(grew(mark), n, `${mark} phải tăng ${n}`);
  assert.ok(Object.keys(after).some((m) => /^e:TypeError@/.test(m)), "phải ghi loại lỗi");

  const soi = await phone();
  await soi.goto(`${base}/?theme=noel`);
  assert.equal(await soi.locator('a[href*="admin"]').count(), 0, "không có link công khai tới /admin");
  const chunks = [];
  soi.on("request", (r) => { if (/\/Soi-.*\.js/.test(r.url())) chunks.push(r.url()); });
  await button(soi, /Mở Rieuphen/).click();
  assert.equal(chunks.length, 0);
  await soi.goto(`${base}/admin`);
  await soi.getByLabel("Khóa").fill("doan-bua");
  assert.equal(chunks.length, 1, "phần /admin phải tải riêng");
  await button(soi, "Mở", true).click();
  await soi.getByText(/Sai khóa/).waitFor();
  assert.equal(await soi.getByText("Chỗ đáng sửa").count(), 0);
  await look(soi, "khoa-noel");
  await soi.getByLabel("Khóa").fill(KEY);
  await button(soi, "Mở", true).click();
  await soi.getByRole("heading", { name: "Tuần này sửa gì?" }).waitFor();
  assert.ok(!soi.url().includes(KEY) && soi.url().endsWith("/admin"), "khóa không được nằm trong URL");
  assert.equal(await soi.evaluate(() => localStorage.getItem("insight:off")), "chu", "máy của chủ app phải tự bị loại");
  // Đúng phễu
  const funnel = soi.locator("#pheu .sheet").filter({ hasText: "Làm quiz" });
  const week = await soi.evaluate(async (key) => {
    const { today, days } = await (await fetch("/api/insight/report", { headers: { "X-Owner-Token": key } })).json();
    const from = new Date(Date.parse(today) - 6 * 864e5).toISOString().slice(0, 10), out = [0, 0, 0, 0, 0];
    for (const [day, list] of Object.entries(days)) if (day >= from) for (const [, , mark, n] of list) { const m = /^f:quiz-lam:(\d)$/.exec(mark); if (m) out[m[1]] += n; }
    return out;
  }, KEY);
  assert.deepEqual((await funnel.locator("li b").allInnerTexts()).map((t) => Number(t.replace(/\D/g, ""))), week);
  // Đúng màn thoát, xem lại được từng bước
  const row = soi.locator("ol.sheet > li").filter({ hasText: 'Thoát ở "Làm câu 3"' });
  await row.locator("summary").first().click();
  await row.getByText("Máy nào bị").waitFor();
  const trail = row.locator("ul details").first();
  await trail.locator("summary").click();
  await trail.getByText("Thoát ở đây").waitFor();
  assert.match(await trail.innerText(), /Nhập biệt danh[\s\S]*bấm "Nút Bắt đầu"[\s\S]*Làm câu 1[\s\S]*Làm câu 2[\s\S]*Làm câu 3[\s\S]*chạm dồn/);
  await soi.locator("#bo-do ~ div details").first().waitFor();
  await look(soi, "soi-noel");
  await soi.goto(`${base}/admin?theme=thuong`); // nhớ khóa trên máy này
  await soi.getByRole("heading", { name: "Tuần này sửa gì?" }).waitFor();
  await soi.locator("ol.sheet > li summary").first().click();
  await soi.getByText("Máy nào bị").waitFor();
  await soi.locator("#bo-do ~ div details").first().waitFor();
  // Dữ liệu thô: có đúng mã gốc, tải được về
  const raw = soi.locator("#tho");
  await raw.locator("tbody button").first().click();
  assert.match(await raw.locator("pre").innerText(), /s  >\/[\s\S]*all = \d+/);
  await raw.scrollIntoViewIfNeeded();
  if (shots) await soi.screenshot({ path: `${shots}/${mode}-tho.png` });
  const [file] = await Promise.all([soi.waitForEvent("download"), button(raw, "Tải CSV").click()]);
  const lines = readFileSync(await file.path(), "utf8").split("\r\n");
  assert.ok(lines[0].endsWith("id,started_at,os,place,weight,sends,width,net,theme,visit,days,load,age,steps,marks") && lines.length > 4, "file CSV phải đủ cột và đủ phiên");
  await look(soi, "soi");
  await soi.getByLabel("Máy", { exact: true }).selectOption(mode === "iphone" ? "android" : "iphone");
  await soi.getByLabel("App", { exact: true }).selectOption("khung");
  await soi.getByText("App này chưa khai phễu").waitFor();
  await look(soi, "soi-loc");

  assert.deepEqual(errors, []);
  console.log(`E2E soi hành vi đạt (${mode})`);
} finally {
  await browser.close();
}
