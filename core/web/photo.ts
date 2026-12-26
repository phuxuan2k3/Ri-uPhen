export type Picture = ImageBitmap | HTMLImageElement;

export async function openPhoto(file: Blob): Promise<Picture> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch { /* vài trình duyệt không mở được kiểu này, thử qua thẻ ảnh */ }
  const url = URL.createObjectURL(file);
  try {
    const img = Object.assign(new Image(), { src: url });
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

/** Thu nhỏ và nén tới khi lọt giới hạn. Vẽ lại nên vị trí chụp và thông tin máy trong ảnh gốc không đi theo. */
export async function compress(file: Blob, side: number, maxBytes: number): Promise<Blob> {
  const photo = await openPhoto(file);
  const canvas = document.createElement("canvas");
  for (let scale = Math.min(1, side / Math.max(photo.width, photo.height)); ; scale *= 0.75) {
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // ảnh PNG nền trong suốt
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (!blob) throw new Error("Không nén được ảnh");
      if (blob.size <= maxBytes) return blob;
    }
  }
}
