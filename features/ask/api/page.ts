import { findBox } from "./routes.ts";

/** Trả index.html kèm thẻ xem trước. Thẻ chỉ có tên chủ hộp, không lộ câu hỏi. */
export async function askPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: request.headers }));
  const found = await findBox(env.DB, url.pathname.split("/")[2] ?? "");

  const title = found ? `Hỏi lén ${found.owner_name}${found.topic && `: ${found.topic}`}` : "Link hỏi này không còn nữa";
  const meta: Record<string, string> = {
    "og:title": title,
    "og:description": found ? "Hỏi gì cũng được, không cần ký tên." : "Bạn tạo link của mình nhé.",
    "og:url": url.origin + url.pathname,
    "og:image": `${url.origin}/og/custom.png`,
  };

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
  return new Response(html.body, { status: page.ok && !found ? 404 : page.status, headers });
}
