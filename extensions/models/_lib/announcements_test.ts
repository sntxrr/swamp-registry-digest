// extensions/models/_lib/announcements_test.ts
import {
  assertEquals,
  assertRejects,
  assertThrows,
} from "jsr:@std/assert@1.0.19";
import { parseAnnouncement, readAnnouncements } from "./announcements.ts";

const W = {
  start: "2026-12-07T08:00:00Z",
  end: "2026-12-14T08:00:00Z",
  firstDay: "2026-12-07",
  lastDay: "2026-12-13",
};

Deno.test("announcements: a file becomes one post, cleaned, with defaults", () => {
  assertEquals(
    parseAnnouncement(
      `title: Lifecycles are GA
url: https://example.test/manual/lifecycles?utm=x#frag
summary: "A state machine on a behavior type.\\u0007"
`,
      "2026-12-13",
    ),
    {
      date: "2026-12-13",
      title: "Lifecycles are GA",
      author: "",
      url: "https://example.test/manual/lifecycles",
      summary: "A state machine on a behavior type.",
    },
  );
});

Deno.test("announcements: rejects expiring links, non-https, typos, no title", () => {
  for (
    const [text, msg] of [
      [
        "title: x\nurl: https://cdn.discordapp.com/attachments/1/2/a.png\n",
        "expires",
      ],
      ["title: x\nurl: http://example.test/\n", "must be https"],
      ["title: x\nsumary: typo\n", "sumary"],
      ["summary: no title\n", "title"],
      ["- just a list\n", "(file)"],
    ]
  ) {
    assertThrows(() => parseAnnouncement(text, "2026-12-13"), Error, msg);
  }
});

Deno.test("announcements: reads files dated inside the window, by name", async () => {
  const dir = await Deno.makeTempDir();
  try {
    const one = (t: string) => `title: ${t}\n`;
    await Deno.writeTextFile(`${dir}/2026-12-06.yaml`, one("before"));
    await Deno.writeTextFile(`${dir}/2026-12-13-b.yaml`, one("last b"));
    await Deno.writeTextFile(`${dir}/2026-12-13-a.yml`, one("last a"));
    await Deno.writeTextFile(`${dir}/2026-12-07.yaml`, one("first day"));
    await Deno.writeTextFile(`${dir}/2026-12-14.yaml`, one("after"));
    await Deno.writeTextFile(`${dir}/2026-12-08-Bad.yaml`, one("not matched"));
    await Deno.writeTextFile(`${dir}/README.md`, "not a post");
    const got = await readAnnouncements(dir, W);
    assertEquals(got.map((a) => a.title), ["first day", "last a", "last b"]);
    await Deno.writeTextFile(`${dir}/2026-12-10.yaml`, "title: [1]\n");
    await assertRejects(
      () => readAnnouncements(dir, W),
      Error,
      "2026-12-10.yaml",
    );
    await Deno.remove(`${dir}/2026-12-10.yaml`);
    await Deno.writeTextFile(`${dir}/2026-02-30-x.yaml`, one("no such day"));
    await assertRejects(
      () => readAnnouncements(dir, W),
      Error,
      "not a real date",
    );
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});
