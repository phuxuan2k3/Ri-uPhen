import { useSyncExternalStore } from "react";

// index.html chọn theme trước khi vẽ trang (tháng 12 tự bật Giáng sinh, trừ khi người dùng đã chọn khác).
const listeners = new Set<() => void>();
export const isNoel = () => document.documentElement.dataset.theme === "noel";

export function setNoel(on: boolean) {
  if (on) document.documentElement.dataset.theme = "noel";
  else delete document.documentElement.dataset.theme;
  document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content = on ? "#0d3528" : "#ffffff";
  try {
    localStorage.setItem("theme", on ? "noel" : "thuong");
  } catch { /* không nhớ được thì chỉ đổi cho lần mở này */ }
  listeners.forEach((notify) => notify());
}

export const useNoel = () => useSyncExternalStore((notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
}, isNoel);
