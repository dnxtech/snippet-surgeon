/** Reads the code blocks out of a docs page. Pages are fetched at run time and never committed. */
import { createHash } from "node:crypto";

export const DOCS_ORIGIN = "https://docs.anoma.net";

/** The pages of the docs' SDK section (checked 2026-12-31; there is no sitemap). */
export const PAGES = [
  "sdk-overview",
  "getting-started",
  "key-management",
  "resources",
  "transfers",
  "swaps",
  "earn",
  "api-clients",
  "best-practices",
  "build-simple-app",
] as const;

export type Block = { page: string; block: number; heading: string; lang: "ts" | "tsx"; code: string };
export type Page = { page: string; url: string; fetchedAt: string; codeHash: string; blocks: Block[] };

/** The docs site ships each page's Markdown source inside its HTML, as strings pushed to `__next_f`. */
export const markdownOf = (html: string): string =>
  [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]!) as string).join("");

export const blocksOf = (page: string, markdown: string): Block[] => {
  const blocks: Block[] = [];
  let heading = "";
  let fence: { lang: string; lines: string[] } | undefined;
  for (const line of markdown.split("\n")) {
    const mark = /^\s*```(\w*)/.exec(line);
    if (fence) {
      if (mark && !mark[1]) {
        if (fence.lang === "ts" || fence.lang === "tsx") {
          blocks.push({ page, block: blocks.length + 1, heading, lang: fence.lang, code: fence.lines.join("\n") });
        }
        fence = undefined;
      } else fence.lines.push(line);
    } else if (mark) {
      fence = { lang: mark[1]!.toLowerCase().replace("typescript", "ts"), lines: [] };
    } else {
      const title = /^#{1,4}\s+(.+)/.exec(line);
      if (title) heading = title[1]!.replace(/`/g, "").trim().slice(0, 80);
    }
  }
  return blocks;
};

export const hashOf = (blocks: Block[]) =>
  createHash("sha256").update(blocks.map((b) => b.code).join("\0")).digest("hex").slice(0, 16);

export const fetchPages = async (pages: readonly string[] = PAGES): Promise<Page[]> =>
  Promise.all(
    pages.map(async (page) => {
      const url = `${DOCS_ORIGIN}/${page}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      const blocks = blocksOf(page, markdownOf(await response.text()));
      // A page that suddenly has no code means the site changed, not that the docs are fixed.
      if (blocks.length === 0) throw new Error(`No code blocks found on ${url}; the page layout may have changed`);
      return { page, url, fetchedAt: new Date().toISOString(), codeHash: hashOf(blocks), blocks };
    }),
  );
