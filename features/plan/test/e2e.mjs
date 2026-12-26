// Kiểm tra app Chốt kèo trên trình duyệt thật (cần Google Chrome và app đang chạy).
// node features/plan/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [android|small|iphone]
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, devices, webkit } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const device = mode === "iphone" ? devices["iPhone 13"] : { ...devices["Pixel 5"], ...(mode === "small" && { viewport: { width: 320, height: 568 } }) };
const errors = [];
const HOUR = 3_600_000;

async function phone(name, timezoneId = "Asia/Ho_Chi_Minh") {
  const context = await browser.newContext({ ...device, locale: "vi-VN", timezoneId });
  await context.addInitScript((name) => {
    if (name && !localStorage.name) localStorage.name = JSON.stringify(name);
    localStorage.theme ??= "thuong";
    window.shared = [];
    navigator.share = async (data) => void window.shared.push(data);
    navigator.canShare = () => true;
  }, name);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  return page;
}
/** Chữ phải đủ tương phản với nền (4.5:1). */
const lowContrast = (page) => page.evaluate(() => {
  const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
  const lum = (c) => [0, 1, 2].map((i) => { const v = c[i] / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const back = (el) => { while (el && !rgb(getComputedStyle(el).backgroundColor)[3]) el = el.parentElement; return getComputedStyle(el ?? document.body).backgroundColor; };
  const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  return [...document.querySelectorAll("main *, header *, footer *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.offsetParent && !el.closest(":disabled")).flatMap((el) => {
    const fill = el.closest("li")?.querySelector(":scope > .fill"); // thanh phiếu nằm dưới chữ: tính cả hai nền
    const worst = Math.min(...[back(el), ...(fill && !el.closest(".bg-brand, .bg-danger, .bg-surface") ? [getComputedStyle(fill).backgroundColor] : [])].map((b) => ratio(getComputedStyle(el).color, b)));
    return worst < 4.5 ? [[worst.toFixed(2), el.textContent.slice(0, 30)]] : [];
  });
});
/** Soi một màn ở cả hai theme: tràn ngang, vùng chạm, cỡ chữ ô nhập, tương phản. */
async function look(page, name) {
  for (const theme of ["thuong", "noel"]) {
    await page.evaluate((t) => { if (t === "noel") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }, theme);
    await page.waitForTimeout(450);
    const where = `${name} (${theme})`;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `${where}: tràn ngang ${overflow}px`);
    const bad = await page.evaluate(() => [
      ...[...document.querySelectorAll("button, a, summary")].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width && (r.height < 43.5 || r.right > innerWidth + 0.5 || r.left < -0.5);
      }),
      ...[...document.querySelectorAll("main .card p, main .card span, main button span")].filter((el) => { // chữ không được lòi khỏi thẻ
        const text = document.createRange(); text.selectNodeContents(el);
        return !el.closest(".truncate, .absolute") && text.getBoundingClientRect().right > el.closest(".card, button").getBoundingClientRect().right + 0.5;
      }),
      ...[...document.querySelectorAll("input")].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16 || el.getBoundingClientRect().right > innerWidth),
    ].map((el) => el.outerHTML.slice(0, 120)));
    assert.deepEqual(bad, [], `${where}: vùng chạm hoặc chữ quá nhỏ, hoặc lòi ra ngoài`);
    assert.deepEqual(await lowContrast(page), [], `${where}: chữ khó đọc`);
    if (shots) {
      await page.screenshot({ path: `${shots}/${name}-${theme}.png` });
      await page.screenshot({ path: `${shots}/${name}-${theme}-full.png`, fullPage: true });
    }
  }
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
}
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });
const heading = (page, name) => page.getByRole("heading", { name });
const vnParts = (at) => { const d = new Date(at + 7 * HOUR); return { clock: d.toISOString().slice(11, 16), date: `${d.getUTCDate()}/${d.getUTCMonth() + 1}` }; };
async function api(method, path, data, token = "") {
  const res = await fetch(`${base}/api${path}`, { method, headers: { "Content-Type": "application/json", "X-Owner-Token": token }, body: data && JSON.stringify(data) });
  return { status: res.status, body: await res.json() };
}

try {
  // --- Tạo kèo từ mẫu: không quá 4 lần chạm là có link ---
  const owner = await phone("Bơ");
  await owner.goto(base);
  await button(owner, "Chốt kèo").click();
  await heading(owner, "Rủ gì đây?").waitFor();
  await look(owner, "1-mau");
  let taps = 0;
  const tap = async (target) => { taps++; await target.click(); };
  await tap(button(owner, "Cà phê"));
  await heading(owner, "Hôm nào đi được?").waitFor();
  await tap(button(owner, "Tiếp"));
  await tap(button(owner, "Tạo link"));
  await button(owner, "Gửi link").waitFor();
  assert.match(owner.url(), /\/plan\/[a-z0-9]{8}$/);
  assert.ok(taps <= 4, `mất ${taps} lần chạm`);
  await owner.goBack(); // lùi về màn chọn mẫu, không đi ngược từng bước
  await heading(owner, "Rủ gì đây?").waitFor();
  await owner.getByRole("link", { name: "Cà phê tám chuyện" }).waitFor();

  // --- Tạo kèo kỹ: sửa tên, đổi mốc, giờ bất kỳ, thêm chỗ ---
  await button(owner, "Nhậu").click();
  await heading(owner, "Hôm nào đi được?").waitFor();
  await owner.getByLabel("Tên kèo").fill("");
  await button(owner, "Tiếp").click();
  await owner.getByText("Tên kèo đang để trống").waitFor();
  await owner.getByLabel("Tên kèo").fill("Nhậu mừng Tí hết ế");
  await button(owner, /^Mai,/).click();
  const hour = (h) => button(owner, `${h}:00`, true);
  assert.equal(await hour(19).getAttribute("aria-pressed"), "true", "mốc điền sẵn phải sáng trên lưới giờ");
  await hour(20).click();
  await owner.getByText("Đã chọn 4/5").waitFor();
  await button(owner, "Ngày giờ khác").click();
  const custom = Math.floor(Date.now() / HOUR) * HOUR + 40 * 24 * HOUR + 15 * 60_000;
  await owner.getByLabel("Ngày giờ khác").fill(new Date(custom + 7 * HOUR).toISOString().slice(0, 16));
  await look(owner, "2-gio");
  await button(owner, "Thêm", true).click();
  await owner.getByText("Đã chọn 5/5").waitFor();
  await hour(21).click();
  await owner.getByText("Tối đa 5 mốc thôi").waitFor();
  const { clock, date } = vnParts(custom);
  await button(owner, new RegExp(`^Bỏ ${clock} .*, ${date}$`)).click();
  await hour(20).click();
  await owner.getByText("Đã chọn 3/5").waitFor();
  await owner.reload(); // lỡ tải lại trang thì không mất gì
  assert.equal(await owner.getByLabel("Tên kèo").inputValue(), "Nhậu mừng Tí hết ế");
  await owner.getByText("Đã chọn 3/5").waitFor();
  await button(owner, "Tiếp").click();
  await heading(owner, "Rồi đi đâu?").waitFor();
  await owner.getByLabel("Chỗ 1").fill("Quán ốc cô Ba, 12/3 Lê Lợi");
  await owner.getByLabel("Chỗ 2").fill("Bờ kè & mồi \"tự nướng\" ở tận cuối đường, qua cây cầu rồi quẹo trái");
  await owner.getByLabel("Chỗ 3").waitFor();
  await owner.getByText("App tự chốt lúc 16:00").waitFor();
  await button(owner, "1 tiếng", true).click();
  await button(owner, "3 tiếng", true).click();
  await owner.getByText("Ai có link cũng thấy giờ, chỗ hẹn").waitFor();
  await look(owner, "3-cho");
  await owner.goBack(); // lùi một bước, dữ liệu còn nguyên
  await owner.getByText("Đã chọn 3/5").waitFor();
  await button(owner, "Tiếp").click();
  await button(owner, "Tạo link").click();
  await owner.getByText("Mới có mình bạn").waitFor();
  const link = owner.url(), id = link.split("/").pop();
  await button(owner, "Gửi link").click();
  assert.deepEqual(await owner.evaluate(() => window.shared), [{ url: link }], "chỉ gửi đúng link, không kèm chữ");
  await owner.evaluate(() => { navigator.clipboard.writeText = async (text) => void (window.copied = text); });
  await button(owner, "Copy link").click();
  await owner.getByText("Đã copy link, dán vào nhóm chat đi.").waitFor();
  assert.equal(await owner.evaluate(() => window.copied), link);
  await look(owner, "4-vua-tao");

  // --- Thẻ xem trước: chỉ có tên kèo ---
  const plan = (await api("GET", `/plans/${id}`)).body;
  const html = await (await fetch(link)).text();
  assert.match(html, /<meta property="og:title" content="Nhậu mừng Tí hết ế"/);
  assert.match(html, /noindex/);
  assert.match(html, /og\/custom\.png/);
  for (const secret of ["Quán ốc", "Bờ kè", "Bơ", ...plan.times.flatMap((t) => Object.values(vnParts(t)))]) assert.ok(!html.includes(secret), `thẻ xem trước lộ: ${secret}`);
  assert.equal((await fetch(`${base}/plan/khongco1`)).status, 404);

  // --- Bạn bè trả lời, máy này đặt múi giờ Mỹ mà giờ vẫn theo Việt Nam ---
  const na = await phone("", "America/Los_Angeles");
  await na.goto(link);
  await heading(na, "Nhậu mừng Tí hết ế").waitFor();
  const shown = await na.locator("main").getByRole("button", { pressed: false }).evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  for (const [i, t] of plan.times.entries()) { const p = vnParts(t); assert.ok(shown[i].startsWith(p.clock) && shown[i].endsWith(`, ${p.date}`), `sai giờ Việt Nam: ${shown[i]}`); }
  await button(na, "Đi", true).click();
  await na.getByText("Biệt danh đang để trống").waitFor();
  await na.getByLabel("Bạn là").fill("Na");
  await button(na, "Đi", true).click();
  await na.getByText("Chạm ít nhất một giờ").waitFor();
  const times = na.getByRole("button", { name: /^\d\d:\d\d / });
  await times.nth(1).click();
  await times.nth(2).click();
  await button(na, /^Bờ kè/).click();
  await look(na, "5-bo-phieu");
  await button(na, "Đi", true).click();
  await na.getByText("Bạn chọn Đi.").waitFor();
  assert.equal(await na.evaluate(() => JSON.parse(localStorage.name)), "Na");
  await look(na, "6-xem-phieu");

  // Xù thì phải khai lý do; lùi lại được
  const huy = await phone("Huy");
  await huy.goto(link);
  await button(huy, "Xù", true).click();
  await heading(huy, "Lý do xù là gì?").waitFor();
  await look(huy, "7-ly-do");
  await huy.goBack();
  await button(huy, "Xù", true).click();
  await button(huy, "Mới gội đầu").click();
  await huy.getByText("Bạn chọn Xù: Mới gội đầu.").waitFor();
  await button(huy, "Sửa phiếu").click(); // đổi ý: phiếu cũ được thay, không thành hai
  await huy.getByRole("button", { name: /^\d\d:\d\d / }).nth(1).click();
  await button(huy, "Để coi", true).click();
  await huy.getByText("Bạn chọn Để coi.").waitFor();
  const votes = (await api("GET", `/plans/${id}`)).body.votes;
  assert.deepEqual(votes.map((v) => [v.name, v.answer, v.times]), [["Bơ", "go", [0, 1, 2]], ["Na", "go", [1, 2]], ["Huy", "maybe", [1]]]);
  await huy.reload();
  await huy.getByText("Bạn chọn Để coi.").waitFor(); // tải lại vẫn nhớ phiếu của mình

  // --- Chuông của người tạo ---
  const bell = await owner.context().newPage();
  await bell.goto(base);
  await bell.getByRole("link", { name: "Thông báo, 2 tin mới" }).click();
  await bell.getByText("Na chọn Đi ở kèo Nhậu mừng Tí hết ế").waitFor();
  await look(bell, "8-chuong");
  await bell.close();

  // --- Link quản lý: mở ở máy khác là có quyền, mã không nằm lại trên thanh địa chỉ ---
  await owner.goto(link);
  await owner.evaluate(() => { navigator.clipboard.writeText = async (text) => void (window.copied = text); });
  await button(owner, "Chép link quản lý").click();
  await owner.getByText("Đã chép link quản lý.").waitFor();
  await look(owner, "9-link-quan-ly");
  const manage = await owner.evaluate(() => window.copied);
  assert.match(manage, new RegExp(`/plan/${id}#[a-z0-9]{32}$`));
  assert.equal(await button(na, "Chép link quản lý").count(), 0, "khách không có link quản lý");
  const laptop = await phone("");
  const sent = [];
  laptop.on("request", (r) => sent.push(r.url()));
  await laptop.goto(manage);
  await button(laptop, "Chốt luôn").waitFor();
  assert.equal(laptop.url(), link, "mã quản lý phải biến khỏi thanh địa chỉ");
  assert.ok(!sent.some((url) => url.split("#")[0].includes(manage.split("#")[1])), "mã quản lý nằm trong đường dẫn gửi lên máy chủ");
  await laptop.reload();
  await button(laptop, "Chốt luôn").waitFor(); // máy này nhớ luôn quyền
  await laptop.goto(`${base}/plan`);
  await laptop.getByRole("link", { name: "Nhậu mừng Tí hết ế" }).waitFor();
  assert.equal((await api("GET", `/plans/${id}`)).body.votes.length, 3, "mở link quản lý không tạo thêm phiếu");
  // Mã sai thì chỉ là khách, và không làm mất phiếu của máy đó
  await na.goto(`${base}/plan`);
  await na.goto(`${link}#${"0".repeat(32)}`);
  await na.getByText("Link quản lý không đúng").waitFor();
  await na.getByText("Bạn chọn Đi.").waitFor();
  assert.equal(await button(na, "Chốt luôn").count(), 0);
  // Dán link quản lý ngay lúc đang xem kèo cũng nhận
  const tablet = await phone("");
  await tablet.goto(link);
  await tablet.getByLabel("Bạn là").waitFor();
  await tablet.evaluate((url) => { location.href = url; }, manage);
  await button(tablet, "Chốt luôn").waitFor();

  // --- Người tạo chốt sớm rồi đổi ---
  await owner.goto(link);
  await button(owner, "Chốt luôn").click();
  await heading(owner, "Chốt cái nào?").waitFor();
  const radios = owner.getByRole("radio");
  assert.equal(await radios.nth(1).getAttribute("aria-checked"), "true", "chọn sẵn mốc đang dẫn");
  await look(owner, "9-chot");
  await button(owner, "Chốt kèo", true).click();
  await owner.getByText("ĐÃ CHỐT").waitFor();
  await owner.getByText(vnParts(plan.times[1]).clock, { exact: true }).waitFor();
  await look(owner, "10-da-chot");
  const map = new URL(await owner.getByRole("link", { name: "Mở bản đồ" }).getAttribute("href"));
  assert.equal(map.host, "www.google.com");
  assert.equal(map.searchParams.get("query"), plan.places[1]);
  if (mode !== "iphone") {
    const [file] = await Promise.all([owner.waitForEvent("download"), button(owner, "Thêm vào lịch").click()]);
    const ics = await readFile(await file.path(), "utf8");
    assert.ok(ics.includes(`DTSTART:${new Date(plan.times[1]).toISOString().replace(/[-:]|\.\d+/g, "")}\r\n`), "sai giờ trong file lịch");
    assert.ok(ics.replaceAll("\r\n ", "").includes("LOCATION:Bờ kè & mồi \"tự nướng\" ở tận cuối đường\\, qua cây cầu"));
  }
  await button(owner, "Đổi giờ, chỗ").click();
  await radios.nth(2).click();
  await button(owner, "Chốt kèo", true).click();
  await owner.getByText(vnParts(plan.times[2]).clock, { exact: true }).waitFor();

  // Người khác thấy kèo đã chốt, không có nút của người tạo; người mới không trả lời được nữa
  await na.reload();
  await na.getByText("ĐÃ CHỐT").waitFor();
  for (const hidden of ["Đổi giờ, chỗ", "Điểm danh", "Sửa phiếu", "Chốt luôn"]) assert.equal(await button(na, hidden).count(), 0);
  await na.getByText(/^Kẹt giờ/).waitFor({ state: "detached" });
  await na.getByRole("link", { name: "Rủ kèo của bạn" }).click();
  assert.match(na.url(), new RegExp(`/plan\\?from=${id}$`));

  // --- Tự chốt khi tới hạn, rồi điểm danh: kèo giả hẹn sau vài giây ---
  const now = Date.now(), soon = now + 9000;
  const quick = (await api("POST", "/plans", { name: "Bơ", title: "Đá banh thiếu người", times: [soon, soon + 48 * HOUR], places: [], closeAt: now + 6000 })).body;
  const key = "k".repeat(31);
  for (const [i, name] of ["Tèo", "Tí trễ hẹn kinh niên"].entries()) assert.equal((await api("PUT", `/plans/${quick.id}/vote`, { name, answer: "go", times: [0] }, key + i)).status, 200);
  assert.equal((await api("PUT", `/plans/${quick.id}/vote`, { name: "Mén", answer: "go", times: [1] }, `${key}2`)).status, 200);
  await owner.evaluate(({ quick, now }) => localStorage.setItem("plan:mine", JSON.stringify([{ ...quick, title: "Đá banh thiếu người", createdAt: now }, ...JSON.parse(localStorage["plan:mine"])])), { quick, now });
  await owner.waitForTimeout(Math.max(0, soon + 500 - Date.now()));
  await owner.goto(`${base}/plan/${quick.id}`);
  await owner.getByText("App tự chốt theo số đông").waitFor();
  await owner.getByText(/^Kẹt giờ/).waitFor(); // Mén đi được hôm khác nên không bị tính là xù
  await button(owner, "Điểm danh").click();
  await heading(owner, "Đứa nào mất tích?").waitFor();
  assert.equal(await button(owner, /Mén/).count(), 0);
  await button(owner, /^Tí trễ hẹn/).click();
  await button(owner, /^Tèo/).click();
  await look(owner, "11-diem-danh");
  await button(owner, "Phát 2 phiếu").click();
  await owner.getByAltText("Phiếu Trùm xù kèo của Tèo").waitFor();
  await button(owner, "Tí trễ hẹn kinh niên").click();
  await owner.getByAltText("Phiếu Trùm xù kèo của Tí trễ hẹn kinh niên").scrollIntoViewIfNeeded();
  await look(owner, "12-phieu");
  await owner.getByRole("switch", { name: "Giáng sinh" }).click(); // đổi theme thì phiếu vẽ lại theo
  await owner.waitForTimeout(800);
  if (shots) await owner.screenshot({ path: `${shots}/12-phieu-giang-sinh.png` });
  await owner.getByRole("switch", { name: "Giáng sinh" }).click();
  await owner.evaluate(() => { window.shared = []; });
  await button(owner, "Chia sẻ phiếu").click();
  await owner.waitForFunction(() => window.shared[0]?.files?.[0]?.type === "image/png");
  // Đứa xù mở link thì thấy ngay phiếu của mình
  await huy.evaluate(({ id, key }) => localStorage.setItem(`plan:key:${id}`, JSON.stringify(key)), { id: quick.id, key: `${key}1` });
  await huy.goto(`${base}/plan/${quick.id}`);
  await heading(huy, "Phiếu của bạn đây").waitFor();
  await huy.getByAltText("Phiếu Trùm xù kèo của Tí trễ hẹn kinh niên").waitFor();

  // --- Kèo không còn, trang riêng tư ---
  await huy.goto(`${base}/plan/khongco1`);
  await huy.getByText("Không tìm thấy kèo").waitFor();
  await look(huy, "13-khong-co");
  await huy.goto(`${base}/privacy`);
  await heading(huy, "Chốt kèo").waitFor();

  assert.deepEqual(errors, []);
  console.log("E2E Chốt kèo đạt");
} finally {
  await browser.close();
}
