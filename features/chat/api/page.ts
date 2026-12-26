import { findRoom } from "./routes.ts";

/** Trả index.html của React, kèm thẻ xem trước cho Facebook/Zalo. Phòng riêng không cho máy tìm kiếm ghi lại. */
export async function chatPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: request.headers }));
  const id = url.pathname.split("/")[2] ?? "";
  const open = !id || id === "new";
  const room = open ? null : await findRoom(env.DB, id);

  const title = room ? `Vô phòng "${room.name}" tám nè` : open ? "Chợ Phèn: ai cũng vô tám được" : "Phòng này giải tán rồi";
  const description = room ? "Bấm vô là nói chuyện liền, khỏi đăng ký. Tin tự xóa sau 24 giờ." : open ? "Khỏi đăng ký, lấy tên bựa rồi vô nói chuyện." : "Phòng vắng một ngày là tự xóa. Bạn mở phòng mới nha.";
  const meta: Record<string, string> = {
    "og:title": title,
    "og:description": description,
    "og:url": url.origin + url.pathname,
    "og:image": `${url.origin}/og/custom.png`,
  };
  const html = new HTMLRewriter()
    .on("title", { element: (el) => void el.setInnerContent(title) })
    .on("head", { element: (el) => void (open || el.append('<meta name="robots" content="noindex">', { html: true })) })
    .on("meta[property]", {
      element(el) {
        const value = meta[el.getAttribute("property") ?? ""];
        if (value) el.setAttribute("content", value);
      },
    })
    .transform(page);

  const headers = new Headers(html.headers);
  headers.delete("etag");
  headers.set("Cache-Control", "no-cache");
  if (!open) headers.set("X-Robots-Tag", "noindex");
  return new Response(html.body, { status: page.ok && !open && !room ? 404 : page.status, headers });
}
