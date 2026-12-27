// Đưa nguyên yêu cầu (kể cả WebSocket và địa chỉ người gọi) sang Worker chính.
export default { fetch: (request, env) => env.APP.fetch(request) };
