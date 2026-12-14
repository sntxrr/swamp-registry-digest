/**
 * Announcements: posts the swamp team makes in the Swamp Club Discord
 * #announcements channel (a release going generally available, a migration
 * tool shipping). Discord has no public feed this job can read, so each post
 * is summarised by hand into one YAML file:
 *
 * ```yaml
 * # <announcementsDir>/2026-12-13-lifecycles.yaml
 * # The filename starts with the post's date; anything after it only keeps
 * # two posts on the same day apart, and orders them.
 * title: Behavior lifecycles are generally available
 * author: stack72
 * url: https://swamp-club.com/manual/tutorials/your-first-lifecycle
 * summary: A lifecycle is a state machine on a behavior type ...
 * ```
 *
 * The text is rendered escaped, capped and stripped of control characters,
 * like every other source. A link must be https and is rebuilt without its
 * query string; a Discord attachment link is refused, because it expires.
 *
 * @module
 */

import { parse } from "jsr:@std/yaml@1.3.0";
import { z } from "npm:zod@4";
import { cleanText, type Window } from "./community.ts";
import { realDate, watchUrl } from "./weekly.ts";

export interface Announcement {
  /** YYYY-MM-DD, from the filename. */
  date: string;
  title: string;
  author: string;
  /** Where to read the whole post, or null. */
  url: string | null;
  summary: string;
}

const FILE_RE = /^(\d{4}-\d{2}-\d{2})(?:-[a-z0-9][a-z0-9-]*)?\.ya?ml$/;

const FileSchema = z.strictObject({
  title: z.string().min(1),
  author: z.string().optional(),
  url: z.string().optional(),
  summary: z.string().optional(),
});

/** One post's file. `file` names it in errors. */
export function parseAnnouncement(
  text: string,
  date: string,
  file = `${date}.yaml`,
): Announcement {
  const got = FileSchema.safeParse(parse(text));
  if (!got.success) {
    const first = got.error.issues[0];
    throw new Error(
      `${file}: ${first.path.join(".") || "(file)"}: ${first.message}`,
    );
  }
  const d = got.data;
  return {
    date,
    title: cleanText(d.title, 120),
    author: cleanText(d.author, 60),
    url: d.url ? watchUrl(d.url, file) : null,
    summary: cleanText(d.summary, 800),
  };
}

/** Posts dated inside the window's calendar days, oldest first. */
export async function readAnnouncements(
  dir: string,
  w: Window,
): Promise<Announcement[]> {
  const found: { date: string; name: string }[] = [];
  for await (const e of Deno.readDir(dir)) {
    const m = e.isFile ? e.name.match(FILE_RE) : null;
    if (!m) continue;
    if (!realDate(m[1])) throw new Error(`${e.name}: not a real date`);
    if (m[1] < w.firstDay || m[1] > w.lastDay) continue;
    found.push({ date: m[1], name: e.name });
  }
  found.sort((a, b) => a.name.localeCompare(b.name));
  const out: Announcement[] = [];
  for (const f of found) {
    out.push(
      parseAnnouncement(
        await Deno.readTextFile(`${dir.replace(/\/+$/, "")}/${f.name}`),
        f.date,
        f.name,
      ),
    );
  }
  return out;
}
