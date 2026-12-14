// Generates the step-by-step pictures in README.md ("For the office manager: your Monday routine").
// Run: npm run readme:images   (builds the app, starts it, writes docs/images/monday-*.png)
import { test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const OUT = join(ROOT, "docs", "images");

type Side = "above" | "below" | "left" | "right" | "inside";
type Callout = { target: Locator; n: number | string; label: string; side?: Side; dx?: number; dy?: number };

// Draw red outlines with numbered labels over elements, in the page itself, so they scale with it.
async function annotate(page: Page, callouts: Callout[]) {
  const boxes = [];
  for (const c of callouts) {
    const b = await c.target.boundingBox();
    if (!b) throw new Error(`no box for callout "${c.label}"`);
    boxes.push({ ...b, n: String(c.n), label: c.label, side: c.side ?? "above", dx: c.dx ?? 0, dy: c.dy ?? 0 });
  }
  await page.evaluate((items) => {
    document.querySelectorAll("[data-callout]").forEach((el) => el.remove()); // the app doesn't reload between steps
    const sx = window.scrollX, sy = window.scrollY;
    for (const it of items) {
      const ring = document.createElement("div");
      Object.assign(ring.style, {
        position: "absolute", left: `${it.x + sx - 4}px`, top: `${it.y + sy - 4}px`, width: `${it.width + 8}px`, height: `${it.height + 8}px`,
        border: "3px solid #e11d48", borderRadius: "10px", zIndex: "2147483646", pointerEvents: "none", boxSizing: "border-box",
      });
      const tag = document.createElement("div");
      tag.innerHTML = `<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#fff;color:#e11d48;font-weight:800;margin-right:8px">${it.n}</span>${it.label}`;
      Object.assign(tag.style, {
        position: "absolute", zIndex: "2147483647", pointerEvents: "none", whiteSpace: "nowrap",
        background: "#e11d48", color: "#fff", font: "600 15px/1 -apple-system, system-ui, sans-serif",
        padding: "6px 14px 6px 6px", borderRadius: "999px", display: "flex", alignItems: "center", boxShadow: "0 2px 6px rgba(0,0,0,.2)",
      });
      ring.dataset.callout = tag.dataset.callout = "1";
      document.body.appendChild(ring);
      document.body.appendChild(tag);
      const tw = tag.offsetWidth, th = tag.offsetHeight;
      let left = it.x, top = it.y - th - 10;
      if (it.side === "below") top = it.y + it.height + 10;
      if (it.side === "left") { left = it.x - tw - 14; top = it.y + it.height / 2 - th / 2; }
      if (it.side === "right") { left = it.x + it.width + 14; top = it.y + it.height / 2 - th / 2; }
      if (it.side === "inside") { left = it.x + it.width - tw - 8; top = it.y + it.height / 2 - th / 2; }
      tag.style.left = `${Math.max(4, left + sx + it.dx)}px`;
      tag.style.top = `${Math.max(4, top + sy + it.dy)}px`;
    }
  }, boxes);
}

async function shot(page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) {
  await page.screenshot({ path: join(OUT, name), clip, animations: "disabled" });
}

const TODAY = new Date("2026-11-30T12:00:00"); // the Monday the sample was exported
const W = 1600;

test.use({ viewport: { width: W, height: 900 }, deviceScaleFactor: 2 });

test("Monday routine pictures", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(TODAY);

  // 1. The export: the CSV file as it comes out of Discovered, shown as a spreadsheet.
  const csv = readFileSync(join(ROOT, "samples", "sample_export.csv"), "utf8").trim().split(/\r?\n/).slice(0, 9);
  const cells = (line: string) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, "").replace(/^"|"$/g, ""));
  const [head, ...rows] = csv.map(cells);
  await page.setContent(`<!doctype html><body style="margin:0;padding:56px 32px 24px;font:14px system-ui;background:#f6f7f9">
    <div id="file" style="background:#fff;border:1px solid #d0d5dd;border-radius:10px;overflow:hidden;display:inline-block">
      <div style="padding:10px 14px;border-bottom:1px solid #d0d5dd;font-weight:600">sample_export.csv</div>
      <table style="border-collapse:collapse">${[head, ...rows]
        .map((r, i) => `<tr>${r.filter((_, j) => j < 8).map((c) => `<${i ? "td" : "th"} style="border:1px solid #e4e7ec;padding:6px 10px;text-align:left;white-space:nowrap;${i ? "" : "background:#f2f4f7"}">${c}</${i ? "td" : "th"}>`).join("")}</tr>`)
        .join("")}</table></div></body>`);
  await annotate(page, [{ target: page.locator("#file"), n: 1, label: "Last week's applicants, exported from Discovered as a CSV file" }]);
  const file = (await page.locator("#file").boundingBox())!;
  await shot(page, "monday-1-export.png", { x: 0, y: 0, width: Math.min(W, file.x + file.width + 32), height: file.y + file.height + 24 });

  // 2. Upload.
  await page.goto("/");
  await page.getByText("Choose CSV file").waitFor();
  const drop = page.getByTestId("file-input").locator("xpath=ancestor::*[self::label or self::div][1]");
  await annotate(page, [
    { target: drop, n: 2, label: "Drag the CSV file here", side: "above" },
    { target: page.getByText("Choose CSV file"), n: 2, label: "…or click Choose CSV file", side: "right" },
  ]);
  await shot(page, "monday-2-upload.png");

  // 3. Results: filters and search.
  await page.getByTestId("try-sample").click();
  await page.getByTestId("results").waitFor();
  const firstRow = page.getByTestId("candidate-table").locator("tbody tr").first();
  await annotate(page, [
    { target: page.getByTestId("type-all").locator(".."), n: 3, label: "Filter: All, Stuck, No status date…", side: "right" },
    { target: page.getByPlaceholder(/Search candidates/), n: 3, label: "Search by anything in a row", side: "inside" },
    { target: firstRow, n: 3, label: "Stuck candidates come first", side: "below", dx: 260 },
  ]);
  await shot(page, "monday-3-results.png", { x: 0, y: 0, width: W, height: 620 });

  // 4a. Pick a hiring manager.
  await page.reload();
  await page.getByTestId("try-sample").click();
  await page.getByTestId("manager-select").click();
  const options = page.getByRole("listbox").or(page.getByRole("menu")).first();
  await options.waitFor();
  await annotate(page, [{ target: options, n: 4, label: "Pick each hiring manager in turn", side: "right", dy: -40 }]);
  await shot(page, "monday-4-manager.png", { x: 0, y: 0, width: W, height: 520 });
  await page.keyboard.press("Escape");

  // 4b. Send in Gmail / Download page for Dana Wu.
  await page.getByTestId("manager-select").click();
  await page.getByTestId("manager-option-dana wu").click();
  await annotate(page, [
    { target: page.getByTestId("open-gmail"), n: 4, label: "Send in Gmail: writes the email and downloads her list", side: "below", dx: -620 },
    { target: page.getByTestId("download-page"), n: 4, label: "Download page", side: "left" },
    { target: firstRow, n: 4, label: "Each row: job, status, days waiting, next action and why", side: "below", dx: 260 },
  ]);
  await shot(page, "monday-4-send.png", { x: 0, y: 0, width: W, height: 620 });

  // 4c. What Gmail opens with: the subject and summary from the compose link (no candidate names).
  await context.route("https://mail.google.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>compose</title>" }));
  await page.reload();
  await page.getByTestId("try-sample").click();
  await page.getByTestId("manager-select").click();
  await page.getByTestId("manager-option-dana wu").click();
  const [gmail, download] = await Promise.all([context.waitForEvent("page"), page.waitForEvent("download"), page.getByTestId("open-gmail").click()]);
  const compose = new URL(gmail.url());
  await gmail.close();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const mail = await context.newPage();
  await mail.setViewportSize({ width: 900, height: 900 });
  await mail.setContent(`<!doctype html><body style="margin:0;padding:56px 32px 32px;background:#f6f7f9;font:15px system-ui">
    <div id="mail" style="width:760px;background:#fff;border:1px solid #d0d5dd;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.08)">
      <div style="padding:12px 18px;border-bottom:1px solid #e4e7ec;color:#475467">To: <span style="color:#98a2b3">(type the manager's address)</span></div>
      <div id="subject" style="padding:12px 18px;border-bottom:1px solid #e4e7ec;font-weight:600">${esc(compose.searchParams.get("su") ?? "")}</div>
      <div id="body" style="padding:16px 18px;white-space:pre-wrap;line-height:1.5">${esc(compose.searchParams.get("body") ?? "")}</div>
      <div style="padding:12px 18px;border-top:1px solid #e4e7ec"><span id="attach" style="display:inline-block;padding:6px 10px;border:1px solid #d0d5dd;border-radius:8px;background:#f9fafb">📎 ${esc(download.suggestedFilename())}</span></div>
    </div></body>`);
  await annotate(mail, [
    { target: mail.locator("#subject"), n: 4, label: "Subject and summary are written for you" },
    { target: mail.locator("#attach"), n: 4, label: "Drag the downloaded page in, then Send", side: "right" },
  ]);
  const box = (await mail.locator("#mail").boundingBox())!;
  await mail.screenshot({ path: join(OUT, "monday-4-email.png"), clip: { x: 0, y: 0, width: 900, height: box.y + box.height + 32 } });
  await mail.close();

  // 4d. The downloaded page the manager opens.
  const path = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const exported = await context.newPage();
  await exported.setViewportSize({ width: W, height: 900 });
  await exported.goto(`file://${path}`);
  await exported.getByTestId("candidate-table").waitFor();
  await annotate(exported, [{ target: exported.getByTestId("export-title"), n: 4, label: "What the manager sees: the same table, ready to read", side: "inside" }]);
  await exported.screenshot({ path: join(OUT, "monday-4-page.png"), clip: { x: 0, y: 0, width: W, height: 560 } });
  await exported.close();

  // 5. Unassigned.
  await page.getByTestId("manager-select").click();
  await page.getByTestId("manager-option-unassigned").click();
  await annotate(page, [{ target: page.getByTestId("manager-select"), n: 5, label: "Unassigned: no manager in Discovered", side: "right", dx: 520 }]);
  await shot(page, "monday-5-unassigned.png", { x: 0, y: 0, width: W, height: 520 });

  // 6. About this file + Details (a messy file, so there is something to explain).
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles(join(ROOT, "samples", "messy", "blank_fields.csv"));
  await page.getByTestId("results").waitFor();
  await annotate(page, [
    { target: page.getByTestId("file-summary"), n: 6, label: "What happened to every row", side: "below" },
    { target: page.getByTestId("file-summary-details"), n: 6, label: "Details: every note, with row numbers", side: "below", dx: -230 },
  ]);
  await shot(page, "monday-6-about.png", { x: 0, y: 0, width: W, height: 520 });
  await page.getByTestId("file-summary-details").click();
  await page.getByTestId("file-details").waitFor();
  await page.waitForTimeout(400);
  await annotate(page, [{ target: page.getByTestId("file-details"), n: 6, label: "Details", side: "above" }]);
  await shot(page, "monday-6-details.png");
  await page.keyboard.press("Escape");

  // 7. Odd rows flagged, Settings and Load another file.
  await page.reload();
  await page.getByTestId("file-input").setInputFiles(join(ROOT, "samples", "messy", "blank_fields.csv"));
  await page.getByTestId("results").waitFor();
  // The Notes column is the last one: scroll the table sideways so it is in the picture.
  const note = page.getByTestId("candidate-table").locator("tbody tr", { hasText: "Cara Diaz" }).locator("td").last(); // "Phone Screen": a status the rules don't know
  await note.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 0));
  await annotate(page, [
    { target: note, n: 7, label: "Notes: odd rows are flagged, e.g. a status the page doesn't know", side: "left" },
    { target: page.getByTestId("open-settings"), n: 7, label: "Settings", side: "left" },
    { target: page.getByTestId("load-another"), n: 7, label: "Load another file", side: "below", dx: -120 },
  ]);
  await shot(page, "monday-7-flags.png", { x: 0, y: 0, width: W, height: 450 });
  await page.reload();
  await page.getByTestId("file-input").setInputFiles(join(ROOT, "samples", "messy", "blank_fields.csv"));
  await page.getByTestId("open-settings").click();
  await page.getByText("When is a candidate stuck?").waitFor();
  await page.waitForTimeout(400);
  const dialog = page.getByRole("dialog");
  await annotate(page, [{ target: dialog, n: 7, label: "Settings: days before each status counts as stuck", side: "left" }]);
  await shot(page, "monday-7-settings.png", { x: 0, y: 0, width: W, height: 480 });
});
