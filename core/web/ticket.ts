import { crabMarkup, type Mood } from "./crab.ts";
import type { Picture } from "./photo.ts";
import { isNoel } from "./theme.ts";

// Giấy, khung hoa và các nét vẽ chung cho phiếu của mọi app. Phiếu rộng 1080, khổ story cao 1920.
export const TICKET_WIDTH = 1080;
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

/** Mở một tờ phiếu có sẵn khung. Vẽ xong gọi done() để lấy ảnh PNG. */
export async function openTicket(height: number, mood: Mood) {
  const sample = "PHIẾU HIỂU BẠN NGƯỜI YÊU RÀNH TREND GIẢI ĐỐ ấỡệửặ 0123456789";
  await Promise.all(["90px 'Itim'", "400 40px 'Be Vietnam Pro'", "600 40px 'Be Vietnam Pro'"].map((f) => document.fonts.load(f, sample)));

  const canvas = document.createElement("canvas");
  const { width: W, height: H } = Object.assign(canvas, { width: TICKET_WIDTH, height });
  const ctx = canvas.getContext("2d")!;
  const palette = colors();
  const { RED, GREEN, PINK, FLOWER } = palette;

  const crab = new Image();
  crab.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 100 100">${crabMarkup(mood, isNoel())}</svg>`)}`;
  await crab.decode();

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
  return {
    ctx, W, H, crab, ...palette,
    /** Một dòng giữa phiếu, tự nhỏ lại nếu dài. small: chữ thường thay cho chữ viết tay. */
    write(text: string, y: number, size: number, color: string, small = false, maxWidth = 860) {
      ctx.fillStyle = color;
      do ctx.font = small ? `600 ${size}px 'Be Vietnam Pro'` : `${size}px 'Itim'`;
      while (ctx.measureText(text).width > maxWidth && (size -= 2) > 20);
      ctx.fillText(text, W / 2, y);
    },
    /** Vòng bút đỏ khoanh quanh dòng chữ cỡ size có chân ở y. */
    circle(y: number, size: number) {
      ctx.strokeStyle = RED;
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.ellipse(W / 2, y - size * 0.327, size * 0.985, size / 2, -0.05, -2.2, Math.PI * 2 - 2.45);
      ctx.stroke();
    },
    /** Ảnh vuông hơi nghiêng như ảnh lấy liền, cắt lệch lên trên vì mặt thường ở nửa trên. y là tâm ảnh. */
    photo(photo: Picture, y: number, size: number) {
      const side = Math.min(photo.width, photo.height);
      ctx.save();
      ctx.translate(W / 2, y);
      ctx.rotate(-0.035);
      ctx.fillStyle = "#fff";
      ctx.fillRect(-size / 2 - 22, -size / 2 - 22, size + 44, size + 44);
      ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) * 0.35, side, side, -size / 2, -size / 2, size, size);
      ctx.restore();
    },
    /** Con dấu nghiêng có khung. */
    stamp(text: string, x: number, y: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.09);
      ctx.font = "92px 'Itim'";
      const wide = Math.min(ctx.measureText(text).width, 700) + 70;
      ctx.fillStyle = PINK;
      ctx.fillRect(-wide / 2, -75, wide, 135);
      ctx.strokeStyle = RED;
      ctx.lineWidth = 8;
      ctx.strokeRect(-wide / 2, -75, wide, 135);
      ctx.fillStyle = RED;
      ctx.fillText(text, 0, 25, 700);
      ctx.restore();
    },
    done: () => new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Không tạo được ảnh"))), "image/png")),
  };
}
