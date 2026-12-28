import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { parseXExport, XExportError, type XDay, type XPost } from "@/lib/x/parse-export";
import { getXDatabase, listXAccounts, saveXImport } from "@/lib/x/store";

// Three months of posts take about 200 KB.
const MAX_FILE_BYTES = 1_500_000;
const MAX_FILES = 4;

const refuse = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

/** Brings in the CSV files downloaded from X's own analytics page. */
export async function POST(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) return refuse("Unauthorized", 401);
  const db = getXDatabase();
  if (!db) return refuse("X import is not available", 503);

  const form = await request.formData();
  const files = form.getAll("files").filter((item): item is File => item instanceof File);
  if (!files.length || files.length > MAX_FILES || files.some((file) => file.size > MAX_FILE_BYTES)) {
    return refuse("Choose the CSV files downloaded from X");
  }
  const typed = String(form.get("followers") ?? "").replace(/\D/g, "");
  const followers = typed ? Number(typed) : null;
  if (followers !== null && followers > 1_000_000_000) return refuse("Invalid follower count");

  try {
    const posts: XPost[] = [];
    const days: XDay[] = [];
    for (const file of files) {
      const data = parseXExport(await file.text());
      if (data.kind === "posts") posts.push(...data.posts);
      else days.push(...data.days);
    }
    const handles = new Set(posts.map((post) => post.handle));
    if (handles.size > 1) return refuse("These files come from different profiles");
    let handle = [...handles][0];
    if (!handle) {
      // The file by day does not name the profile, so it needs one that is known.
      const known = await listXAccounts(db, workspaceId);
      if (known.length !== 1) return refuse("Include the Content file, which names the profile");
      handle = known[0].handle;
    }
    await saveXImport(db, workspaceId, { handle, posts, days, followers, now: new Date() });
    return NextResponse.json({
      success: true,
      data: { handle, posts: posts.filter((post) => !post.isReply).length, days: days.length },
    });
  } catch (error) {
    if (error instanceof XExportError) return refuse("This does not look like an X analytics file");
    console.error("[X Import] Failed:", error instanceof Error ? error.message : error);
    return refuse("Import failed. Try again.", 500);
  }
}
