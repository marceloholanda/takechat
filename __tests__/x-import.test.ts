import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mock = vi.hoisted(() => ({
  env: {} as Record<string, unknown>,
  workspace: vi.fn(),
  accounts: vi.fn(),
  context: vi.fn(),
  media: vi.fn(),
  insights: vi.fn(),
  followers: vi.fn(),
  history: vi.fn(),
}));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: mock.env }) }));
vi.mock("@/lib/auth", () => ({ getCurrentWorkspaceId: mock.workspace }));
vi.mock("@/lib/db/client", () => ({
  prisma: { instagramAccount: { findMany: mock.accounts, findFirst: vi.fn(async () => null) } },
}));
vi.mock("@/lib/instagram/provider", () => ({
  createInstagramContext: mock.context,
  getAllUserMedia: mock.media,
  getMediaInsights: mock.insights,
  PermissionError: class extends Error {},
}));
vi.mock("@/lib/reports/follower-history", () => ({
  ensureFollowerHistory: mock.followers,
  getFollowerHistory: mock.history,
}));

import { GET as history } from "@/app/api/instagram/overview/history/route";
import { GET as overview } from "@/app/api/instagram/overview/route";
import { POST } from "@/app/api/x/import/route";
import { parseCsv, parseXExport, postedAt, XExportError } from "@/lib/x/parse-export";
import { followerTotals, type XDatabase } from "@/lib/x/store";

/** Real SQLite behind D1's interface, so that the SQL itself is tested. */
function database(): XDatabase {
  // The project's Node types are older than this module.
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as unknown as {
    DatabaseSync: new (file: string) => {
      exec(sql: string): void;
      prepare(sql: string): { all(...values: unknown[]): unknown[] };
    };
  };
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(path.resolve(__dirname, "../cloudflare/x-schema.sql"), "utf8"));
  const prepare = (sql: string, values: unknown[] = []) => ({
    bind: (...next: unknown[]) => prepare(sql, next),
    all: async <T,>() => ({ results: db.prepare(sql).all(...values) as T[] }),
  });
  return {
    prepare,
    batch: async (statements) => {
      for (const statement of statements) await statement.all();
    },
  };
}

const POST_HEADER =
  "ID do post,Data,Texto do post,Link do post,Impressões,Curtidas,Engajamentos,Itens Salvos,Compartilhamentos,Novos seguidores,Respostas,Reposts,Visitas ao perfil,Expansões de Detalhes,Cliques na URL,Cliques de hashtag,Cliques de link permanente,Visualizações de mídia,Visualizações de vídeo";
const DAY_HEADER =
  "Data,Impressões,Curtidas,Engajamentos,Itens Salvos,Compartilhamentos,Novos seguidores,Perda de seguidores,Respostas,Reposts,Visitas ao perfil,Criar Post,Visualizações de vídeo,Visualizações de mídia";

/** Id of a post made at that moment. */
const idAt = (iso: string) =>
  String((BigInt(Date.parse(iso)) - BigInt(1_288_834_974_657)) << BigInt(22));
const row = (iso: string, text: string, media: string, views = 100, handle = "Marcelo_1") => {
  const id = idAt(iso);
  return `${id},"Mon, Dec 28, 2026","${text}",https://x.com/${handle}/status/${id},${views},5,20,3,2,0,4,1,0,0,0,0,0,${media},`;
};
const postsFile = [
  POST_HEADER,
  row("2026-12-28T10:00:00Z", 'Com ""aspas"", vírgula\ne linha', "80", 1000),
  row("2026-12-27T10:00:00Z", "@alguem valeu!", "", 7),
  row("2026-12-26T10:00:00Z", "a".repeat(277), "", 300),
].join("\n");
const daysFile = [
  DAY_HEADER,
  '"Mon, Dec 28, 2026",1,1,1,1,1,11,1,1,1,1,0,0,0',
  '"Sun, Dec 27, 2026",1,1,1,1,1,5,2,1,1,1,0,0,0',
  '"Sat, Dec 26, 2026",1,1,1,1,1,1,0,1,1,1,0,0,0',
].join("\n");

function send(files: string[], followers?: string) {
  const form = new FormData();
  for (const [index, file] of files.entries()) {
    form.append("files", new File([file], `${index}.csv`, { type: "text/csv" }));
  }
  if (followers !== undefined) form.append("followers", followers);
  return POST(new NextRequest("https://example.com/api/x/import", { method: "POST", body: form }));
}
const read = async (query = "") =>
  (await overview(new NextRequest(`https://example.com/api/instagram/overview${query}`))).json();

beforeEach(() => {
  vi.clearAllMocks();
  mock.env.X_DB = database();
  mock.workspace.mockResolvedValue("workspace");
  mock.accounts.mockResolvedValue([]);
  mock.context.mockResolvedValue({});
  mock.insights.mockResolvedValue({ reach: 50, views: 60, saved: 1, shares: 2 });
  mock.followers.mockResolvedValue(200);
  mock.history.mockResolvedValue([]);
});

describe("X export files", () => {
  it("reads quoted commas, quotes and line breaks", () => {
    expect(parseCsv('\uFEFFa,b\r\n"1, ""x""\ny",2\r\n')).toEqual([
      ["a", "b"],
      ['1, "x"\ny', "2"],
    ]);
  });

  it("takes the time of a post from its id", () => {
    expect(postedAt(idAt("2026-12-28T10:00:00Z"))).toBe("2026-12-28T10:00:00.000Z");
  });

  it("maps the numbers and tells posts from replies", () => {
    const data = parseXExport(postsFile);
    if (data.kind !== "posts") throw new Error("expected posts");
    expect(data.posts.map((post) => post.isReply)).toEqual([false, true, false]);
    expect(data.posts[0]).toMatchObject({
      handle: "Marcelo_1",
      text: 'Com "aspas", vírgula\ne linha',
      hasMedia: true,
      views: 1000,
      likes: 5,
      comments: 4,
      saved: 3,
      shares: 3,
    });
  });

  it("knows a short post by its views or its article link", () => {
    const data = parseXExport(
      [
        POST_HEADER,
        row("2026-12-28T10:00:00Z", "texto curto", "", 39480),
        row("2026-12-28T09:00:00Z", "x.com/i/article/2130…", "", 200),
        row("2026-12-28T08:00:00Z", "Solta a carta", "", 3324),
      ].join("\n")
    );
    if (data.kind !== "posts") throw new Error("expected posts");
    expect(data.posts.map((post) => post.isReply)).toEqual([false, false, true]);
  });

  it("reads the columns in English too", () => {
    const english = parseXExport("Date,New follows,Unfollows\n\"Fri, Jan 2, 2026\",3,1");
    expect(english).toEqual({ kind: "days", days: [{ date: "2026-01-02", follows: 3, unfollows: 1 }] });
  });

  it("refuses anything else", () => {
    for (const file of ["", "a,b\n1,2", "<html></html>", `${POST_HEADER}\nx,y,z`]) {
      expect(() => parseXExport(file)).toThrow(XExportError);
    }
    expect(() =>
      parseXExport([POST_HEADER, row("2026-12-28T10:00:00Z", "x", "1").replace("https://x.com/", "https://evil.example/")].join("\n"))
    ).toThrow(XExportError);
  });
});

describe("follower totals", () => {
  const days = [
    { date: "2026-12-26", net: 1 },
    { date: "2026-12-27", net: 3 },
    { date: "2026-12-28", net: 10 },
  ];
  it("counts back from the known total", () => {
    expect(followerTotals(days, { followers: 1031, date: "2026-12-28", dayNet: 10 })).toEqual([
      { date: "2026-12-26", followers: 1018, delta: 1 },
      { date: "2026-12-27", followers: 1021, delta: 3 },
      { date: "2026-12-28", followers: 1031, delta: 10 },
    ]);
  });
  it("counts forward when a later file brings new days", () => {
    const totals = followerTotals(days, { followers: 1021, date: "2026-12-27", dayNet: 3 });
    expect(totals.at(-1)?.followers).toBe(1031);
  });
  it("adds what the last day gained after the total was typed", () => {
    // Typed when the day had +2; the day ended with +10.
    const totals = followerTotals(days, { followers: 1023, date: "2026-12-28", dayNet: 2 });
    expect(totals.at(-1)?.followers).toBe(1031);
  });
});

describe("X import", () => {
  it("shows the profile in the overview with the same numbers", async () => {
    const answer = await send([postsFile, daysFile], "1.031");
    expect(await answer.json()).toEqual({
      success: true,
      data: { handle: "Marcelo_1", posts: 2, days: 3 },
    });
    const { data } = await read();
    expect(data.accounts).toEqual([{ id: "x:Marcelo_1", username: "Marcelo_1 (X)" }]);
    expect(data.posts).toHaveLength(2);
    expect(data.posts[0]).toMatchObject({ views: 1000, reach: null, likes: 5, comments: 4, mediaType: "X_MEDIA" });
    expect(data.posts[1].mediaType).toBe("X_TEXT");
    expect(data.totals).toMatchObject({ posts: 2, views: 1300, likes: 10 });
    expect(data.followers).toBe(1031);
    expect(data.followerHistory.at(-1)).toEqual({ date: "2026-12-28", followers: 1031, delta: 10 });
    expect(data.insightsAvailable).toBe(true);
  });

  it("updates the numbers when the same files come again", async () => {
    await send([postsFile, daysFile], "1031");
    await send([postsFile.replace(",1000,5,", ",2000,9,")], "");
    const { data } = await read();
    expect(data.posts).toHaveLength(2);
    expect(data.posts[0]).toMatchObject({ views: 2000, likes: 9 });
    expect(data.followers).toBe(1031);
  });

  it("joins Instagram and X, newest first, and sums followers", async () => {
    mock.accounts.mockResolvedValue([{ id: "a", username: "one", provider: "META" }]);
    mock.media.mockResolvedValue([
      { id: "1", timestamp: "2026-12-27T10:00:00Z", like_count: 2, comments_count: 1, media_type: "IMAGE" },
    ]);
    mock.history.mockResolvedValue([
      { date: "2026-12-28", followers: 190, delta: null },
      { date: "2026-12-30", followers: 200, delta: 10 },
    ]);
    await send([postsFile, daysFile], "1031");
    const { data } = await read();
    expect(data.posts.map((post: { username: string }) => post.username)).toEqual([
      "Marcelo_1 (X)",
      "one",
      "Marcelo_1 (X)",
    ]);
    expect(data.followers).toBe(1231);
    // The last imported total holds for the days after the import.
    expect(data.followerHistory.map((point: { followers: number }) => point.followers)).toEqual([1221, 1231]);
    expect(mock.insights).toHaveBeenCalledTimes(1);

    const onlyX = (await read("?instagramAccountId=x:Marcelo_1")).data;
    expect(onlyX.account).toEqual({ id: "x:Marcelo_1", username: "Marcelo_1 (X)" });
    expect(onlyX.followers).toBe(1031);
    expect(onlyX.posts).toHaveLength(2);
    const onlyInstagram = (await read("?instagramAccountId=a")).data;
    expect(onlyInstagram.followers).toBe(200);
    expect(onlyInstagram.posts).toHaveLength(1);
  });

  it("does not let X take the place of Instagram posts", async () => {
    mock.accounts.mockResolvedValue([{ id: "a", username: "one", provider: "META" }]);
    mock.media.mockResolvedValue(
      [1, 2, 3].map((day) => ({
        id: `ig-${day}`,
        timestamp: `2026-12-0${day}T10:00:00Z`,
        like_count: 1,
        comments_count: 0,
        media_type: "IMAGE",
      }))
    );
    await send([postsFile], "1031");
    const { data } = await read("?count=2");
    // Two of each, although every X post is newer.
    expect(data.posts.map((post: { id: string }) => post.id).filter((id: string) => id.startsWith("ig"))).toEqual([
      "ig-3",
      "ig-2",
    ]);
    expect(data.totals.posts).toBe(4);
  });

  it("keeps Instagram's followers when X has no total", async () => {
    mock.accounts.mockResolvedValue([{ id: "a", username: "one", provider: "META" }]);
    mock.media.mockResolvedValue([]);
    mock.history.mockResolvedValue([{ date: "2026-12-28", followers: 200, delta: null }]);
    await send([postsFile, daysFile]);
    const { data } = await read();
    expect(data.followers).toBe(200);
    expect(data.followerHistory).toHaveLength(1);
  });

  it("gives the history chart every post of the period", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00Z"), toFake: ["Date"] });
    await send([postsFile], "10");
    const url = "https://example.com/api/instagram/overview/history?instagramAccountId=";
    const page = await (await history(new NextRequest(`${url}x:Marcelo_1`))).json();
    expect(page.data).toMatchObject({ after: null });
    expect(page.data.posts).toHaveLength(2);
    expect((await history(new NextRequest(`${url}x:outro`))).status).toBe(404);
    vi.useRealTimers();
  });

  it("keeps workspaces apart", async () => {
    await send([postsFile, daysFile], "1031");
    mock.workspace.mockResolvedValue("another");
    const { data } = await read();
    expect(data?.posts ?? []).toEqual([]);
    expect((await read("?instagramAccountId=x:Marcelo_1")).success).toBe(false);
  });

  it("refuses wrong files, mixed profiles and strangers", async () => {
    expect((await send(["a,b\n1,2"])).status).toBe(400);
    expect((await send([])).status).toBe(400);
    expect((await send([daysFile], "5")).status).toBe(400);
    const other = [POST_HEADER, row("2026-12-28T11:00:00Z", "x", "1", 1, "outro")].join("\n");
    expect((await send([postsFile, other])).status).toBe(400);
    expect((await read()).data?.posts ?? []).toEqual([]);
    mock.workspace.mockResolvedValue(null);
    expect((await send([postsFile])).status).toBe(401);
  });

  it("is not offered without the database", async () => {
    delete mock.env.X_DB;
    expect((await send([postsFile])).status).toBe(503);
  });
});
