export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* trình duyệt trong Zalo, Facebook hay chặn, dùng cách cũ bên dưới */ }
  const area = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
  area.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
  document.body.append(area);
  area.select();
  area.setSelectionRange(0, text.length);
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
}

/** Trình duyệt nằm trong app khác (Zalo, Facebook, TikTok...) thường không tải file được. */
export const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Zalo|TikTok|musical_ly|Bytedance|Line\//i.test(navigator.userAgent);

/** Mở bảng chia sẻ của điện thoại. Trả về false nếu máy không hỗ trợ. */
export async function shareNative(data: ShareData): Promise<boolean> {
  if (!navigator.share || (data.files && !navigator.canShare?.(data))) return false;
  try {
    await navigator.share(data);
    return true;
  } catch (err) {
    return (err as Error).name === "AbortError"; // người dùng tự đóng thì không coi là lỗi
  }
}
