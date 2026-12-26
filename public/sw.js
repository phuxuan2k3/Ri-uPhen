// Chỉ dùng để nhận thông báo, không lưu trang để chạy ngoại tuyến.
const LINES = ["Có nạn nhân mới sập bẫy quiz của bạn", "Có đứa vừa làm quiz, vào coi nó sai cỡ nào", "Có biến ở quiz của bạn, vào hóng liền"];
addEventListener("push", (e) => {
  e.waitUntil(registration.showNotification("RiêuPhen", {
    body: LINES[Math.floor(Math.random() * LINES.length)], icon: "/icon-192.png", tag: "quiz", renotify: true, data: "/notifications",
  }));
});
addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data));
});
