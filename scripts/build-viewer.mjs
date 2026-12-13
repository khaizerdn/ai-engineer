/**
 * Bundles the downloadable page's script (src/viewer/main.tsx) into public/export-viewer.js.
 * It uses the app's own ResultsView, so the downloaded page always matches the web page.
 *
 *   node scripts/build-viewer.mjs                 build once (run before `next build`)
 *   node scripts/build-viewer.mjs --watch -- CMD  rebuild on every change while CMD runs (e.g. `next dev`)
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const watch = args.includes("--watch");
const command = args.includes("--") ? args.slice(args.indexOf("--") + 1) : [];

// Modules the read-only page never uses, replaced by src/viewer/stubs.tsx to keep the file small.
const STUBBED = ["@/components/EmailActions", "@/components/GmailAllDrafts", "@/lib/gmail"];
const stubs = {
  name: "viewer-stubs",
  setup(build) {
    const filter = new RegExp(`^(${STUBBED.map((m) => m.replace(/[/@]/g, "\\$&")).join("|")})$`);
    build.onResolve({ filter }, () => ({ path: fileURLToPath(new URL("../src/viewer/stubs.tsx", import.meta.url)) }));
  },
};

const options = {
  absWorkingDir: root,
  entryPoints: ["src/viewer/main.tsx"],
  outfile: "public/export-viewer.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  jsx: "automatic",
  minify: true,
  legalComments: "none",
  tsconfig: "tsconfig.json",
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
  // The components carry Next's "use client" marker, which means nothing in a plain bundle.
  logOverride: { "module-level-directive": "silent" },
  plugins: [stubs],
};

if (!watch) {
  await esbuild.build(options);
  console.log("Built public/export-viewer.js");
} else {
  const ctx = await esbuild.context({
    ...options,
    plugins: [
      stubs,
      {
        name: "report",
        setup(build) {
          build.onEnd((result) => {
            if (!result.errors.length) console.log("[viewer] public/export-viewer.js up to date");
          });
        },
      },
    ],
  });
  await ctx.watch();
  if (command.length) {
    const child = spawn(command[0], command.slice(1), { stdio: "inherit", shell: process.platform === "win32" });
    const stop = () => child.kill("SIGINT");
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    child.on("exit", async (code) => {
      await ctx.dispose();
      process.exit(code ?? 0);
    });
  }
}
