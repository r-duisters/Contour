import { NextResponse } from "next/server";
import { createReadStream, readdirSync, statSync } from "fs";
import { Readable } from "stream";
import path from "path";
import { fromRepoRoot } from "@/lib/repo-root";
import { chooseApk } from "./apk";

/** The most recent mtime anywhere under these directories, or null. */
function newestMtime(dirs: string[]): number | null {
  let newest: number | null = null;
  const walk = (dir: string) => {
    let entries: string[];
    try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const full = path.join(dir, name);
      let st;
      try { st = statSync(full); } catch { continue; }
      if (st.isDirectory()) walk(full);
      else if (newest === null || st.mtimeMs > newest) newest = st.mtimeMs;
    }
  };
  dirs.forEach(walk);
  return newest;
}

export const dynamic = "force-dynamic";

/**
 * A path's mtime in ms, or null when it is not there.
 *
 * android/ is the Capacitor shell and stayed at the repository root; the
 * server's cwd is apps/web, so every path goes through `fromRepoRoot`.
 */
function builtAt(path: string): number | null {
  try {
    return statSync(fromRepoRoot(path)).mtimeMs;
  } catch {
    return null;
  }
}

/**
 * Hands the freshly built APK to the phone, so installing a new shell is a tap
 * on a link rather than a cable. Streamed from the build output rather than a
 * copy, so it can never serve a stale version.
 *
 * Which build that is comes from `chooseApk` — the signed one whenever there
 * is one. When there is not, the debug APK is still served, because a person
 * installing their own build on their own bench is the ordinary case and a 404
 * would help nobody. But it is served *marked*: `X-Build-Debug` and a `DEBUG-`
 * filename, so a `debuggable=true` build cannot be handed out looking like the
 * real thing. See `apk.ts` for what `debuggable` costs.
 */
export async function GET() {
  const build = chooseApk(builtAt);
  if (!build) {
    return NextResponse.json(
      {
        error:
          "No build yet. Run: npm run android:release (signed), " +
          "or npm run android:build for a debug build.",
      },
      { status: 404 },
    );
  }

  let size: number;
  let built: Date;
  try {
    const stat = statSync(fromRepoRoot(build.path));
    size = stat.size;
    built = stat.mtime;
  } catch {
    // Chosen a moment ago and gone now — a Gradle clean mid-request.
    return NextResponse.json(
      { error: "The build disappeared while it was being read. Try again." },
      { status: 404 },
    );
  }

  // A same-day rebuild that silently failed still leaves yesterday's date on
  // the file, so compare against the newest source instead of trusting it.
  const newestSource = newestMtime([
    fromRepoRoot("apps/web/src"),
    fromRepoRoot("packages/core/src"),
    fromRepoRoot("packages/ui/src"),
    fromRepoRoot("apps/web/public/icons"),
  ]);
  const stale = newestSource !== null && newestSource > built.getTime();
  const debug = build.variant === "debug";
  const stamp = built.toISOString().slice(0, 16).replace("T", "-").replace(":", "");
  const marks = `${debug ? "DEBUG-" : ""}${stale ? "STALE-" : ""}`;
  const stream = Readable.toWeb(createReadStream(fromRepoRoot(build.path))) as ReadableStream;
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="contour-${marks}${stamp}.apk"`,
      // Read this before installing: a failed Gradle run leaves the previous
      // APK in place, and nothing else says so.
      "X-Build-Stale": String(stale),
      // An unsigned, `debuggable=true` build — fine on a bench, not something
      // to install on a phone that holds a real portfolio, and not something
      // to distribute. `adb shell run-as` reads the whole app data directory
      // on one of these without root.
      "X-Build-Debug": String(debug),
      "X-Build-Variant": build.variant,
      "Cache-Control": "no-store",
    },
  });
}
