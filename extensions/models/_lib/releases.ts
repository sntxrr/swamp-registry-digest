/**
 * How many builds of the swamp binary were released in the window.
 *
 * This is the fallback for a week with no Swamp Weekly file: without it the
 * issue reads as if nothing shipped. It is a count and a link, not a list.
 * Most builds are small fixes, and picking the ones that matter is a person's
 * job (write a `swampWeeklyDir` file for that).
 *
 * Read from GitHub's public API with no token. Only `published_at` is used,
 * so no release text reaches the page.
 *
 * @module
 */

import { getText, type Window } from "./community.ts";

export interface SwampReleases {
  /** The repository's releases page. */
  url: string;
  /** Builds published in the window; null when GitHub could not be read. */
  count: number | null;
}

export const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;

/** Release pages carry full notes and assets (~16 KB each), so keep them small. */
const PER_PAGE = 30;
const MAX_PAGES = 20;

export const releasesUrl = (repo: string) =>
  `https://github.com/${repo}/releases`;

/** Releases published in [start, end). Throws rather than undercount. */
export async function countReleases(
  repo: string,
  w: Pick<Window, "start" | "end">,
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  const lo = Date.parse(w.start);
  const hi = Date.parse(w.end);
  // By id: a release published between two reads shifts the pages, and the
  // last one on a page would be counted again on the next.
  const seen = new Set<number>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const list = JSON.parse(
      await getText(
        `https://api.github.com/repos/${repo}/releases?per_page=${PER_PAGE}&page=${page}`,
        fetchFn,
        "application/vnd.github+json",
      ),
    );
    if (!Array.isArray(list)) throw new Error("releases is not a list");
    let older = 0;
    for (const r of list) {
      const t = Date.parse(String(r?.published_at ?? ""));
      if (!Number.isFinite(t) || typeof r?.id !== "number") {
        throw new Error("a release has no id or published_at");
      }
      if (t < lo) older++;
      else if (t < hi) seen.add(r.id);
    }
    // Newest first, but by commit date, so wait for a whole page of older ones.
    if (list.length < PER_PAGE || older === list.length) return seen.size;
  }
  throw new Error(`more than ${MAX_PAGES} pages of releases`);
}
