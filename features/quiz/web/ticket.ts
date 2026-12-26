import { crabMarkup, MOODS } from "../../../core/web/crab.ts";
import type { Picture } from "../../../core/web/photo.ts";
import { isNoel } from "../../../core/web/theme.ts";
import { isAboutOwner, verdict, type Kind } from "../shared.ts";

/** Có ảnh mặt thì phiếu dài bằng khổ story 9:16. */
export const TICKET = { width: 1080, height: 1520, storyHeight: 1920 };
// Phiếu bé ngoan hồng; Giáng sinh thì nền thông, viền vàng, bông thành trạng nguyên đỏ
const colors = () => isNoel()
  ? { INK: "#ffffff", RED: "#ffd166", GREEN: "#e8b84a", PINK: "#0d3528", TEXT: "#e3efe8", FLOWER: "#e5383b" }
  : { INK: "#1c1a19", RED: "#d13a14", GREEN: "#1f7a4d", PINK: "#ffe0d6", TEXT: "#1c1a19", FLOWER: "#ff6a3d" };

function flower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ffc83d";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

/** Vẽ "phiếu bé ngoan" ghi điểm, trả về ảnh PNG. */
export async function drawTicket(input: { kind: Kind; player: string; owner: string; score: number; total: number; photo: Picture | null }): Promise<Blob> {
  const sample = "PHIẾU HIỂU BẠN RÀNH TREND GIẢI ĐỐ ấỡệửặ 0123456789";
  await Promise.all(["90px 'Itim'", "400 40px 'Be Vietnam Pro'", "600 40px 'Be Vietnam Pro'"].map((f) => document.fonts.load(f, sample)));

  const canvas = document.createElement("canvas");
  const { width: W, height: H } = Object.assign(canvas, { width: TICKET.width, height: input.photo ? TICKET.storyHeight : TICKET.height });
  const ctx = canvas.getContext("2d")!;
  const { INK, RED, GREEN, PINK, TEXT, FLOWER } = colors();
  const { title, line, level } = verdict(input.kind, input.score, input.total, input.player);

  const crab = new Image();
  crab.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 100 100">${crabMarkup(MOODS[level]!, isNoel())}</svg>`)}`;
  await crab.decode();

  const write = (text: string, y: number, size: number, color: string, font = "'Itim'", maxWidth = 860) => {
    ctx.fillStyle = color;
    do ctx.font = `${font.includes("Be") ? "600 " : ""}${size}px ${font}`;
    while (ctx.measureText(text).width > maxWidth && (size -= 2) > 20);
    ctx.fillText(text, W / 2, y);
  };

  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 8;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.lineWidth = 2;
  ctx.strokeRect(66, 66, W - 132, H - 132);
  for (const [x, y] of [[57, 57], [W - 57, 57], [57, H - 57], [W - 57, H - 57]] as const) {
    ctx.fillStyle = PINK;
    ctx.fillRect(x - 58, y - 58, 116, 116);
    flower(ctx, x + (x < W / 2 ? 18 : -18), y + (y < H / 2 ? 18 : -18), 27, FLOWER);
  }

  ctx.textAlign = "center";
  const heading = isAboutOwner(input.kind) ? "PHIẾU HIỂU BẠN" : input.kind === "trend" ? "PHIẾU RÀNH TREND" : "PHIẾU GIẢI ĐỐ";
  const reason = isAboutOwner(input.kind) ? `vì đã trả lời đúng về ${input.owner}` : `vì đã giải câu đố của ${input.owner}`;
  const small = "'Be Vietnam Pro'";
  /** Điểm số và vòng bút đỏ khoanh quanh, y là chân chữ. */
  const writeScore = (y: number, size: number) => {
    write(`${input.score}/${input.total}`, y, size, RED);
    ctx.strokeStyle = RED;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(W / 2, y - size * 0.327, size * 0.985, size / 2, -0.05, -2.2, Math.PI * 2 - 2.45);
    ctx.stroke();
  };

  ctx.textAlign = "center";
  if (input.photo) {
    write(heading, 205, 110, RED);
    write(input.player, 320, 92, INK);
    // Ảnh vuông hơi nghiêng như ảnh lấy liền, cắt lệch lên trên vì mặt thường ở nửa trên
    const { photo } = input, side = Math.min(photo.width, photo.height), size = 780;
    ctx.save();
    ctx.translate(W / 2, 790);
    ctx.rotate(-0.035);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-size / 2 - 22, -size / 2 - 22, size + 44, size + 44);
    ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) * 0.35, side, side, -size / 2, -size / 2, size, size);
    ctx.restore();
    // Con dấu lời phê đóng đè lên mép dưới ảnh
    ctx.save();
    ctx.translate(W / 2 - 60, 1165);
    ctx.rotate(-0.09);
    ctx.font = "92px 'Itim'";
    const wide = Math.min(ctx.measureText(title).width, 700) + 70;
    ctx.fillStyle = PINK;
    ctx.fillRect(-wide / 2, -75, wide, 135);
    ctx.strokeStyle = RED;
    ctx.lineWidth = 8;
    ctx.strokeRect(-wide / 2, -75, wide, 135);
    ctx.fillStyle = RED;
    ctx.fillText(title, 0, 25, 700);
    ctx.restore();
    ctx.drawImage(crab, W - 290, 1370, 210, 210);
    writeScore(1545, 250);
    write(line, 1690, 44, TEXT, small);
    write(reason, 1755, 34, TEXT, small);
    write("RiêuPhen", 1835, 46, GREEN);
  } else {
    write(heading, 235, 124, RED);
    write("Phát cho", 330, 42, TEXT, small);
    write(input.player, 430, 100, INK);
    ctx.setLineDash([4, 12]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(220, 462);
    ctx.lineTo(W - 220, 462);
    ctx.stroke();
    ctx.setLineDash([]);
    write(reason, 535, 42, TEXT, small);
    writeScore(850, 330);
    write(title, 1040, 104, INK);
    write(line, 1115, 40, TEXT, small);
    ctx.drawImage(crab, W / 2 - 120, 1135, 240, 240);
    write("RiêuPhen", 1430, 48, GREEN);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Không tạo được ảnh"))), "image/png"));
}
