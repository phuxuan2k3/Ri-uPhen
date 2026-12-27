// Chỉ dùng để nhận thông báo, không lưu trang để chạy ngoại tuyến.
// Tín hiệu báo không kèm nội dung nên câu chữ phải hợp với mọi app.
const LINES = ["Có biến, vào hóng liền", "Có đứa vừa đụng tới bạn, vào coi", "Tụi nó réo bạn kìa"];
addEventListener("push", (e) => {
  e.waitUntil(Promise.all([
    registration.showNotification("Rieuphen", {
      body: LINES[Math.floor(Math.random() * LINES.length)], icon: "/icon-192.png", tag: "tin", renotify: true, data: "/notifications",
    }),
    // Số đỏ trên icon ở màn hình chính. Tín hiệu báo không kèm số tin nên tạm ghi 1, mở app thì sửa lại cho đúng
    navigator.setAppBadge?.(1).catch(() => {}),
    // App đang mở thì xem tin ngay, khỏi đợi tới phút sau
    clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage("push"))),
  ]));
});
addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data));
});
