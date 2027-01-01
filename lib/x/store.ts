/**
 * Numbers of the workspace's X profiles, kept in D1 (see cloudflare/x-schema.sql).
 * Without the database, as in a self-hosted copy, X is simply not offered.
 */

import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { OverviewPost } from "@/app/api/instagram/overview/route";
import type { FollowerHistoryPoint } from "@/lib/reports/follower-history";
import type { XDay, XPost } from "@/lib/x/parse-export";

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T>(): Promise<{ results: T[] }>;
}
export interface XDatabase {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}

export interface XAccount {
  /** Told apart from Instagram account ids by the prefix. */
  id: string;
  handle: string;
  /** Name for the lists where X and Instagram accounts are together. */
  username: string;
  followers: number | null;
  /** Follower total per day, ascending, up to the last import. */
  followerHistory: FollowerHistoryPoint[];
  importedAt: string;
}

const ID_PREFIX = "x:";
const ROWS_PER_STATEMENT = 1000;

export const isXAccountId = (id: string) => id.startsWith(ID_PREFIX);

export function getXDatabase(): XDatabase | null {
  try {
    return (getCloudflareContext().env as unknown as { X_DB?: XDatabase }).X_DB ?? null;
  } catch {
    // Outside Cloudflare there is no request context.
    return null;
  }
}

interface AccountRow {
  handle: string;
  followers: number | null;
  followers_date: string | null;
  followers_day_net: number;
  imported_at: string;
}
interface DayRow {
  handle: string;
  date: string;
  net: number;
}

/**
 * Follower total at the end of each day. One total is known, and the days say
 * how many came and left, so the others follow from it in both directions.
 */
export function followerTotals(
  days: Array<{ date: string; net: number }>,
  known: { followers: number; date: string; dayNet: number }
): FollowerHistoryPoint[] {
  const ascending = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const net = (list: typeof days) => list.reduce((sum, day) => sum + day.net, 0);
  // Total before the first day of the list.
  let total =
    known.followers - known.dayNet - net(ascending.filter((day) => day.date < known.date));
  return ascending.map((day) => {
    total += day.net;
    return { date: day.date, followers: Math.max(0, total), delta: day.net };
  });
}

export async function listXAccounts(db: XDatabase, workspaceId: string): Promise<XAccount[]> {
  const [accounts, days] = await Promise.all([
    db
      .prepare(
        "SELECT handle, followers, followers_date, followers_day_net, imported_at FROM x_account WHERE workspace_id = ? ORDER BY handle"
      )
      .bind(workspaceId)
      .all<AccountRow>(),
    db
      .prepare(
        "SELECT handle, date, follows - unfollows AS net FROM x_day WHERE workspace_id = ? ORDER BY date"
      )
      .bind(workspaceId)
      .all<DayRow>(),
  ]);
  return accounts.results.map((row) => {
    const history =
      row.followers === null || !row.followers_date
        ? []
        : followerTotals(
            days.results.filter((day) => day.handle === row.handle),
            { followers: row.followers, date: row.followers_date, dayNet: row.followers_day_net }
          );
    return {
      id: `${ID_PREFIX}${row.handle}`,
      handle: row.handle,
      username: `${row.handle} (X)`,
      followers: history.at(-1)?.followers ?? row.followers,
      followerHistory: history,
      importedAt: row.imported_at,
    };
  });
}

/** Posts of one profile, newest first. Replies to other people are left out. */
export async function listXPosts(
  db: XDatabase,
  workspaceId: string,
  account: XAccount,
  { since, limit }: { since?: string; limit: number }
): Promise<OverviewPost[]> {
  const { results } = await db
    .prepare(
      `SELECT id, posted_at, text, has_media, views, likes, comments, saved, shares FROM x_post
       WHERE workspace_id = ? AND handle = ? AND is_reply = 0 AND posted_at >= ?
       ORDER BY posted_at DESC LIMIT ?`
    )
    .bind(workspaceId, account.handle, since ?? "", limit)
    .all<{
      id: string;
      posted_at: string;
      text: string;
      has_media: number;
      views: number;
      likes: number;
      comments: number;
      saved: number;
      shares: number;
    }>();
  return results.map((row) => ({
    id: `${ID_PREFIX}${row.id}`,
    username: account.username,
    caption: row.text.trim().slice(0, 120) || null,
    permalink: `https://x.com/${account.handle}/status/${row.id}`,
    thumbnailUrl: null,
    mediaType: row.has_media ? "X_MEDIA" : "X_TEXT",
    timestamp: row.posted_at,
    views: row.views,
    // X gives no reach, so the overview shows its views in the reach column.
    reach: row.views,
    likes: row.likes,
    comments: row.comments,
    saved: row.saved,
    shares: row.shares,
  }));
}

/**
 * Saves an import over what was there. Rows go as JSON, many per statement: D1
 * allows few statements per request, few values in each and 2 MB per value.
 */
export async function saveXImport(
  db: XDatabase,
  workspaceId: string,
  { handle, posts, days, followers, now }: {
    handle: string;
    posts: XPost[];
    days: XDay[];
    /** Follower total today, when the person typed it. */
    followers: number | null;
    now: Date;
  }
): Promise<void> {
  const lastDay = days.reduce<XDay | null>(
    (last, day) => (!last || day.date > last.date ? day : last),
    null
  );
  const statements = [
    db
      .prepare(
        `INSERT INTO x_account (workspace_id, handle, imported_at) VALUES (?, ?, ?)
         ON CONFLICT (workspace_id, handle) DO UPDATE SET imported_at = excluded.imported_at`
      )
      .bind(workspaceId, handle, now.toISOString()),
  ];
  for (let i = 0; i < posts.length; i += ROWS_PER_STATEMENT) {
    statements.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO x_post
             (workspace_id, handle, id, posted_at, text, has_media, is_reply, views, likes, comments, saved, shares)
           SELECT ?1, ?2, value ->> 'id', value ->> 'postedAt', value ->> 'text', value ->> 'hasMedia',
             value ->> 'isReply', value ->> 'views', value ->> 'likes', value ->> 'comments',
             value ->> 'saved', value ->> 'shares'
           FROM json_each(?3)`
        )
        .bind(workspaceId, handle, JSON.stringify(posts.slice(i, i + ROWS_PER_STATEMENT)))
    );
  }
  if (days.length) {
    statements.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO x_day (workspace_id, handle, date, follows, unfollows)
           SELECT ?1, ?2, value ->> 'date', value ->> 'follows', value ->> 'unfollows' FROM json_each(?3)`
        )
        .bind(workspaceId, handle, JSON.stringify(days))
    );
  }
  if (followers !== null) {
    statements.push(
      db
        .prepare(
          `UPDATE x_account SET followers = ?3, followers_date = ?4, followers_day_net = ?5
           WHERE workspace_id = ?1 AND handle = ?2`
        )
        .bind(
          workspaceId,
          handle,
          followers,
          lastDay?.date ?? now.toISOString().slice(0, 10),
          lastDay ? lastDay.follows - lastDay.unfollows : 0
        )
    );
  }
  await db.batch(statements);
}
