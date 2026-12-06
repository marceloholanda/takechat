import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { syncAccountProfile } from "@/lib/instagram/sync-profile";

/**
 * Brings each connected account's username and display name up to date with
 * Instagram. The Worker runs this every five minutes, so a rename made on
 * Instagram appears in TakeChat shortly after, without reconnecting.
 *
 * One failing account does not stop the others; its error is returned in the
 * response and logged, but not stored as an operational event, because an
 * account with an expired token would otherwise add one every five minutes.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET || process.env.NEXTAUTH_SECRET;

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const accounts = await prisma.instagramAccount.findMany({
    where: {
      OR: [
        { provider: "META", accessToken: { not: "" } },
        { provider: "ZERNIO", zernioAccountId: { not: null } },
      ],
    },
    select: {
      id: true,
      workspaceId: true,
      username: true,
      name: true,
      instagramId: true,
      accessToken: true,
      provider: true,
      zernioAccountId: true,
    },
  });

  const renamed: Array<{ from: string; to: string }> = [];
  const failures: Array<{ username: string; reason: string }> = [];

  for (const account of accounts) {
    try {
      const update = await syncAccountProfile(account);
      if (update && update.username !== account.username) {
        renamed.push({ from: account.username, to: update.username });
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Unknown error";
      failures.push({ username: account.username, reason });
      console.warn(
        `[Profile Sync] Could not sync @${account.username}: ${reason}`
      );
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      accounts: accounts.length,
      renamed,
      failures,
    },
  });
}
