import { prisma } from "@/lib/db/client";
import { createInstagramContext, getUserInfo } from "@/lib/instagram/provider";

export interface SyncableAccount {
  id: string;
  workspaceId: string;
  username: string;
  name: string | null;
  instagramId: string;
  accessToken: string;
  provider: "META" | "ZERNIO";
  zernioAccountId: string | null;
}

export interface ProfileUpdate {
  username: string;
  name: string | null;
}

/**
 * The stored profile should change only when Instagram reports something
 * different. A missing username keeps the stored one, so an incomplete response
 * can never blank an account; a missing display name clears it, because
 * Instagram omits the field when the account has no name set.
 */
export function profileUpdate(
  stored: { username: string; name: string | null },
  current: { username?: string | null; name?: string | null }
): ProfileUpdate | null {
  const username = current.username?.trim() || stored.username;
  const name = current.name?.trim() || null;
  if (username === stored.username && name === stored.name) return null;
  return { username, name };
}

/**
 * Copies the account's current Instagram username and display name into the
 * database, so renames made on Instagram reach the dashboard. Returns the new
 * values when anything changed, otherwise null.
 */
export async function syncAccountProfile(
  account: SyncableAccount
): Promise<ProfileUpdate | null> {
  const context = await createInstagramContext(account);
  const info = await getUserInfo({ context });
  const update = profileUpdate(account, info);
  if (!update) return null;

  await prisma.instagramAccount.update({
    where: { id: account.id },
    data: update,
  });
  return update;
}
