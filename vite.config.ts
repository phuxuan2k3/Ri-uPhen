import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Khi sửa giao diện: `npm run dev` ở một cửa sổ, `npm run dev:ui` ở cửa sổ khác
  server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
});
