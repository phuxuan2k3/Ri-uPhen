/** Đợi mọi hiệu ứng có hồi kết chạy xong rồi mới đo hay chụp. Tuyết rơi thì chạy mãi nên không tính. */
export const settle = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity));
