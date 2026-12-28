// extensions/models/_lib/releases_test.ts
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1.0.19";
import { countReleases, REPO_RE } from "./releases.ts";

const W = { start: "2026-12-21T08:00:00Z", end: "2026-12-28T08:00:00Z" };

interface Rel {
  id: number;
  published_at: string | null;
}

/** GitHub's paging over a fixed list, newest first. */
function github(all: Rel[]) {
  const pages: number[] = [];
  const f: typeof fetch = (input) => {
    const u = new URL(String(input));
    assertEquals(u.pathname, "/repos/o/r/releases");
    const page = Number(u.searchParams.get("page"));
    const per = Number(u.searchParams.get("per_page"));
    pages.push(page);
    return Promise.resolve(
      new Response(JSON.stringify(all.slice((page - 1) * per, page * per))),
    );
  };
  return { f, pages };
}

const rels = (n: number, at: string, from = 0): Rel[] =>
  Array.from({ length: n }, (_, i) => ({ id: from + i, published_at: at }));

Deno.test("releases: start is inclusive, end exclusive", async () => {
  const { f } = github([
    { id: 1, published_at: W.end },
    { id: 2, published_at: "2026-12-28T07:59:59Z" },
    { id: 3, published_at: W.start },
    { id: 4, published_at: "2026-12-21T07:59:59Z" },
  ]);
  assertEquals(await countReleases("o/r", W, f), 2);
});

Deno.test("releases: reads past newer builds, stops after a page of older ones", async () => {
  const { f, pages } = github([
    ...rels(40, "2026-12-29T00:00:00Z"),
    ...rels(65, "2026-12-24T00:00:00Z", 100),
    ...rels(300, "2026-12-01T00:00:00Z", 1000),
  ]);
  assertEquals(await countReleases("o/r", W, f), 65);
  assertEquals(pages, [1, 2, 3, 4, 5]);
});

Deno.test("releases: a build seen on two pages counts once", async () => {
  const list = rels(30, "2026-12-24T00:00:00Z");
  const { f } = github([...list, list[29]]);
  assertEquals(await countReleases("o/r", W, f), 30);
});

Deno.test("releases: throws rather than undercount", async () => {
  await assertRejects(
    () => countReleases("o/r", W, github(rels(700, "2026-12-24T00:00:00Z")).f),
    Error,
    "more than 20 pages",
  );
  await assertRejects(
    () => countReleases("o/r", W, github([{ id: 1, published_at: null }]).f),
    Error,
    "no id or published_at",
  );
  await assertRejects(
    () =>
      countReleases(
        "o/r",
        W,
        () => Promise.resolve(new Response("{}", { status: 200 })),
      ),
    Error,
    "not a list",
  );
});

Deno.test("releases: the repo is owner/name only", () => {
  assert(REPO_RE.test("swamp-club/swamp"));
  for (const bad of ["swamp", "a/b/c", "a/b?x=1", "../x", "a/b c"]) {
    assert(!REPO_RE.test(bad), bad);
  }
});
