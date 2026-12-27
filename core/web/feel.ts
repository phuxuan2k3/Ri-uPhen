// Android: dùng API rung chính thức.
// iPhone: Safari không có API rung. Công tắc hệ thống (input switch, iOS 17.4 trở lên) tự rung khi gạt,
// nên ta gạt một công tắc ẩn. Đây là mẹo, Apple có thể chặn ở bản iOS nào đó; khi ấy chỉ còn hiệu ứng hình.
let iosSwitch: HTMLLabelElement | undefined;
function iosTick() {
  if (!iosSwitch) {
    iosSwitch = document.createElement("label");
    iosSwitch.ariaHidden = "true";
    iosSwitch.style.cssText = "position:fixed;left:-99px;opacity:0;pointer-events:none";
    iosSwitch.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(iosSwitch);
  }
  const focused = document.activeElement as HTMLElement | null;
  iosSwitch.click();
  if (document.activeElement !== focused) focused?.focus({ preventScroll: true }); // công tắc giành con trỏ thì bàn phím bị cụp
}

// Web không chỉnh được độ mạnh, chỉ chỉnh được độ dài. Rung mạnh là một nhịp dài, không dồn nhiều nhịp (chủ dự án chốt 27/12/2026).
const PATTERN = { tap: 12, strong: 80, success: [20, 50, 40], error: [40, 40, 40] };
export function haptic(kind: keyof typeof PATTERN = "tap") {
  try {
    if (typeof navigator.vibrate === "function") navigator.vibrate(PATTERN[kind]);
    else if (/iPhone/.test(navigator.userAgent)) iosTick(); // iPhone chỉ có đúng một kiểu nhịp
  } catch { /* có trình duyệt chặn rung */ }
}

/** Rung bù lúc nhấc tay: iPhone không cho rung giữa lúc đang giữ hay đang kéo. Máy đã rung được thì thôi. */
export function hapticOnRelease() {
  if (typeof navigator.vibrate !== "function") haptic("strong");
}

/** Rung cho mọi thứ bấm được trong app, khỏi phải gắn từng nút. Nút cần rung mạnh thì thêm data-haptic="strong". */
export function enableTapHaptics() {
  document.addEventListener("click", (e) => {
    const hit = (e.target as Element).closest<HTMLElement>("button:not(:disabled), a, summary, input[type=radio]");
    if (hit) haptic(hit.dataset.haptic === "strong" ? "strong" : "tap");
  });
}
