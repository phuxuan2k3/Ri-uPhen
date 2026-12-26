import { findGroup, readGroup } from "./routes.ts";
import { money, totalOf } from "../shared.ts";

/** Trả index.html của React, kèm thẻ xem trước cho Facebook/Zalo (bot của họ không chạy JavaScript). */
export async function splitPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: request.headers }));
  const row = await findGroup(env.DB, url.pathname.split("/")[2] ?? "");
  const group = row && readGroup(row);

  const title = group ? `${group.title}: ai nợ ai?` : "Nhóm này không còn nữa";
  const description = group
    ? `${group.members.length} người, hết ${money(totalOf(group.expenses))}. Chọn tên bạn để coi phần mình.`
    : "Nhóm đã hết hạn hoặc bị xóa. Bạn tạo nhóm mới nhé.";
  const meta: Record<string, string> = {
    "og:title": title,
    "og:description": description,
    "og:url": url.origin + url.pathname,
    "og:image": `${url.origin}/og/custom.png`,
  };

  // setInnerContent và setAttribute tự mã hóa chữ người dùng nhập
  const html = new HTMLRewriter()
    .on("title", { element: (el) => void el.setInnerContent(title) })
    .on("head", { element: (el) => void el.append('<meta name="robots" content="noindex">', { html: true }) })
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
  headers.set("X-Robots-Tag", "noindex");
  return new Response(html.body, { status: page.ok && !group ? 404 : page.status, headers });
}
