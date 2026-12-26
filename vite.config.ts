import { execSync } from "node:child_process";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Mã bản đang chạy, gửi kèm khi người dùng báo lỗi
const version = (() => { try { return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim(); } catch { return "?"; } })();

export default defineConfig({
  define: { "import.meta.env.VITE_VERSION": JSON.stringify(version) },
  plugins: [react(), tailwindcss()],
  // Khi sửa giao diện: `npm run dev` ở một cửa sổ, `npm run dev:ui` ở cửa sổ khác
  server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
});
