import { encode } from "uqr";
import { money } from "../shared.ts";
import { bankName, type Account } from "./account.ts";
import { vietQr } from "./vietqr.ts";

export const QR_IMAGE = { width: 720, height: 960 };

/** Vẽ ảnh QR ngay trên máy. Luôn mực đen giấy trắng, theme nào quét cũng nhạy. */
export async function drawQr(account: Account, amount: number, from: string, to: string): Promise<Blob> {
  await Promise.all(["600 40px 'Be Vietnam Pro'", "700 40px 'Be Vietnam Pro'"].map((f) => document.fonts.load(f, `${to} đ 0123456789`)));
  const canvas = document.createElement("canvas");
  const { width: W, height: H } = Object.assign(canvas, QR_IMAGE);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const { data, size } = encode(vietQr(account, amount, `${from} tra tien`), { ecc: "M", border: 4 });
  const dot = Math.floor(W / size), edge = Math.round((W - dot * size) / 2);
  ctx.fillStyle = "#000000";
  data.forEach((row, y) => row.forEach((on, x) => { if (on) ctx.fillRect(edge + x * dot, edge + y * dot, dot, dot); }));

  ctx.textAlign = "center";
  const write = (text: string, y: number, size: number, weight: number, color: string) => {
    ctx.fillStyle = color;
    do ctx.font = `${weight} ${size}px 'Be Vietnam Pro', sans-serif`;
    while (ctx.measureText(text).width > W - 60 && (size -= 2) > 20);
    ctx.fillText(text, W / 2, y);
  };
  write(money(amount), 762, 68, 700, "#c4262e");
  write(`${bankName(account.bin)} ${account.number}`, 836, 42, 600, "#1c1a19");
  write(`Chuyển cho ${to}`, 900, 36, 600, "#5f5956");
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Không tạo được ảnh"))), "image/png"));
}
