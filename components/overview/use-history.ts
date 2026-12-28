import type { OverviewHistoryPage } from "@/app/api/instagram/overview/history/route";
import type { OverviewPost } from "@/app/api/instagram/overview/route";
import { useEffect, useRef, useState } from "react";

// A stop for a cursor that never ends: thousands of posts in one account.
const MAX_PAGES = 60;

interface Account {
  id: string;
  username: string;
}

export interface OverviewHistory {
  posts: OverviewPost[];
  loading: boolean;
  /** Accounts whose posts could not all be read. */
  failed: string[];
}

/**
 * Posts of every account over the last months. They arrive page by page and the
 * list grows as they do. A new `version` reads everything again and swaps the
 * old posts only at the end.
 */
export function useHistory(accounts: Account[], version: number): OverviewHistory {
  const [state, setState] = useState({
    run: "",
    done: false,
    posts: [] as OverviewPost[],
    failed: [] as string[],
  });
  const latest = useRef(accounts);
  const key = accounts.map((account) => account.id).join(",");
  const run = `${version}:${key}`;

  useEffect(() => {
    latest.current = accounts;
  });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const { signal } = controller;
    const posts = new Map<string, OverviewPost>();
    const failed: string[] = [];

    const load = async (account: Account) => {
      try {
        let after: string | null = null;
        for (let page = 0; page === 0 || (after && page < MAX_PAGES); page++) {
          const params = new URLSearchParams({ instagramAccountId: account.id });
          if (after) params.set("after", after);
          const response: Response = await fetch(
            `/api/instagram/overview/history?${params}`,
            { cache: "no-store", signal }
          );
          const body: { success: boolean; data?: OverviewHistoryPage } =
            await response.json();
          if (!body.success || !body.data) throw new Error("History unavailable");
          for (const post of body.data.posts) posts.set(post.id, post);
          after = body.data.after;
          if (signal.aborted) return;
          setState((current) =>
            current.done ? current : { run, done: false, posts: [...posts.values()], failed: [] }
          );
        }
      } catch {
        failed.push(account.username);
      }
    };

    void Promise.all(latest.current.map(load)).then(() => {
      if (!signal.aborted) {
        setState({ run, done: true, posts: [...posts.values()], failed });
      }
    });
    return () => controller.abort();
  }, [key, run]);

  return {
    posts: state.posts,
    loading: key !== "" && !(state.done && state.run === run),
    failed: state.failed,
  };
}
