import { findQuiz } from "./routes.ts";
import { quizTitle } from "../shared.ts";

/** Trả index.html của React, kèm thẻ xem trước cho Facebook/Zalo (bot của họ không chạy JavaScript). */
export async function quizPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: request.headers }));
  const row = await findQuiz(env.DB, url.pathname.split("/")[2] ?? "");

  const title = row ? quizTitle(row.kind, row.owner_name, row.title) : "Quiz này không còn nữa";
  const description = row
    ? `${(JSON.parse(row.questions) as unknown[]).length} câu hỏi, làm xong được phát phiếu ngay.`
    : "Quiz đã hết hạn hoặc bị xóa. Bạn tạo quiz của mình nhé.";
  const meta: Record<string, string> = {
    "og:title": title,
    "og:description": description,
    "og:url": url.origin + url.pathname,
    "og:image": `${url.origin}/og/${row?.kind ?? "trend"}.png`,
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
  return new Response(html.body, { status: page.ok && !row ? 404 : page.status, headers });
}
