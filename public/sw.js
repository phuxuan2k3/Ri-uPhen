// Chỉ dùng để nhận thông báo, không lưu trang để chạy ngoại tuyến.
// Tín hiệu báo không kèm nội dung nên câu chữ phải hợp với mọi app.
const LINES = ["Có biến, vào hóng liền", "Có đứa vừa đụng tới bạn, vào coi", "Tụi nó réo bạn kìa"];
addEventListener("push", (e) => {
  e.waitUntil(registration.showNotification("Rieuphen", {
    body: LINES[Math.floor(Math.random() * LINES.length)], icon: "/icon-192.png", tag: "tin", renotify: true, data: "/notifications",
  }));
});
addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data));
});
