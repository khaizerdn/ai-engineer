import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AS_OF, AS_OF_TEXT, PLAN, planFor, type PlannedTest } from "./plan";

/**
 * The recorded end-to-end walkthrough (npm run test:walkthrough).
 *
 * Every test runs in one shared browser page, so the whole run is one continuous recording in
 * evidence/recording/. Each test opens with a card that defines it (from plan.ts) before
 * anything happens, and ends with a "passed" card that is only reached when every check passed.
 */

const ROOT = join(__dirname, "..", "..");
const RECORDING_DIR = join(ROOT, "evidence", "recording");
const SIZE = { width: 1280, height: 800 };

let context: BrowserContext;
let page: Page;
let firstTestInWorker: number | null = null;

test.beforeAll(async ({ browser }, testInfo) => {
  context = await browser.newContext({
    viewport: SIZE,
    acceptDownloads: true,
    recordVideo: { dir: testInfo.outputPath("videos"), size: SIZE },
  });
  // Stand-in for Gmail, so no real Google page is opened.
  await context.route("https://mail.google.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>Gmail</title>" }),
  );
  page = await context.newPage();
  // Days are counted up to today: pin today to the Monday the sample was exported.
  await page.clock.setFixedTime(new Date(AS_OF));
});

test.afterAll(async () => {
  const video = page.video();
  await context.close();
  if (!video) return;
  mkdirSync(RECORDING_DIR, { recursive: true });
  // One file per worker: a failing test restarts the worker, so a second part would follow.
  const part = firstTestInWorker && firstTestInWorker > 1 ? `-from-test-${firstTestInWorker}` : "";
  await video.saveAs(join(RECORDING_DIR, `e2e-walkthrough${part}.webm`));
});

// ---------------------------------------------------------------------------------------------
// Cards and captions

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CARD_STYLE = `
  * { box-sizing: border-box; margin: 0; }
  body { font: 18px/1.5 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #18181b; background: #fafafa;
         height: 100vh; display: flex; align-items: center; justify-content: center; }
  main { width: 1120px; background: white; border: 1px solid #e4e4e7; border-radius: 16px; padding: 40px 48px; }
  .kicker { font-size: 14px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #0284c7; }
  h1 { font-size: 32px; line-height: 1.2; margin: 6px 0 14px; letter-spacing: -.01em; }
  .about { font-size: 19px; color: #3f3f46; margin-bottom: 18px; }
  dl { display: grid; grid-template-columns: 200px 1fr; gap: 6px 16px; font-size: 16px; margin-bottom: 18px; }
  dt { color: #71717a; } dd { margin: 0; }
  h2 { font-size: 15px; font-weight: 600; color: #71717a; margin-bottom: 8px; }
  ul { list-style: none; padding: 0; display: grid; gap: 6px; font-size: 16px; }
  li { display: flex; gap: 10px; } li::before { content: "○"; color: #a1a1aa; flex: none; width: 18px; }
  .passed li::before { content: "✓"; color: #16a34a; font-weight: 700; }
  .badge { display: inline-block; background: #dcfce7; color: #166534; font-weight: 600; font-size: 15px;
           border-radius: 999px; padding: 4px 14px; margin-bottom: 12px; }
`;

function cardHtml(t: PlannedTest, index: number, passed: boolean): string {
  return `<!DOCTYPE html><html><head><title>Test ${index + 1}</title><style>${CARD_STYLE}</style></head><body>
  <main class="${passed ? "passed" : ""}">
    <div class="kicker">Test ${index + 1} of ${PLAN.length}${passed ? " · result" : " · what this test is about"}</div>
    <h1>${escape(t.title)}</h1>
    ${passed ? `<div class="badge">Passed: all ${t.checks.length} checks</div>` : `<p class="about">${escape(t.about)}</p>
    <dl><dt>Requirement in the brief</dt><dd>${escape(t.requirement)}</dd><dt>Input</dt><dd>${escape(t.input)}</dd></dl>`}
    <h2>${passed ? "Checked" : "To pass, all of these must be true"}</h2>
    <ul>${t.checks.map((c) => `<li>${escape(c)}</li>`).join("")}</ul>
  </main></body></html>`;
}

function introHtml(): string {
  return `<!DOCTYPE html><html><head><title>Walkthrough</title><style>${CARD_STYLE}</style></head><body><main>
    <div class="kicker">Stuck candidates · evidence</div>
    <h1>End-to-end walkthrough: ${PLAN.length} tests, each defined before it runs</h1>
    <p class="about">Every required feature from the exercise brief is checked in a real browser (Chromium) against the
    production build, with the customer's sample file and with messy files.</p>
    <dl><dt>Days counted up to</dt><dd>${AS_OF_TEXT}, the day the sample was exported, so the numbers never change</dd>
    <dt>How to read it</dt><dd>Each test opens with a card: what it is about, the requirement it covers, the input and what
    must be true to pass. Captions at the bottom say what is being checked. A green card follows only if every check passed.</dd>
    <dt>Plan in writing</dt><dd>evidence/TEST_PLAN.md (same text as the cards)</dd></dl>
    <h2>The tests</h2>
    <ul style="grid-template-columns: 1fr 1fr; column-gap: 32px">${PLAN.map((t, i) => `<li>${i + 1}. ${escape(t.title)}</li>`).join("")}</ul>
  </main></body></html>`;
}

/** Long enough to read the card: about 3 words a second, between 6 and 14 seconds. */
function readingTime(t: PlannedTest): number {
  const words = [t.title, t.about, t.requirement, t.input, ...t.checks].join(" ").split(/\s+/).length;
  return Math.min(14_000, Math.max(6_000, (words / 3) * 1000));
}

/** A caption bar at the bottom of the screen saying what is being checked. Clicks pass through it. */
async function step(text: string, holdMs = 1300) {
  await page.evaluate((text) => {
    let bar = document.getElementById("walkthrough-caption");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "walkthrough-caption";
      bar.setAttribute("aria-hidden", "true");
      Object.assign(bar.style, {
        position: "fixed", left: "50%", bottom: "18px", transform: "translateX(-50%)", zIndex: "2147483647",
        maxWidth: "1100px", padding: "10px 18px", borderRadius: "10px", background: "rgba(24,24,27,.92)",
        color: "white", font: "500 17px/1.4 -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
        pointerEvents: "none", boxShadow: "0 6px 24px rgba(0,0,0,.25)",
      });
      document.body.appendChild(bar);
    }
    bar.textContent = text;
  }, text);
  console.log(`    · ${text}`);
  await page.waitForTimeout(holdMs);
}

/** Defines a test: its card first, then the steps, then the "passed" card. */
function walk(id: string, body: () => Promise<void>) {
  const { test: planned, index } = planFor(id);
  test(`${index + 1}. ${planned.title}`, async () => {
    firstTestInWorker ??= index + 1;
    if (index === 0) {
      await page.setContent(introHtml());
      await page.waitForTimeout(9_000);
    }
    console.log(`\n── Test ${index + 1} of ${PLAN.length}: ${planned.title}`);
    console.log(`   About: ${planned.about}`);
    console.log(`   Requirement: ${planned.requirement}`);
    console.log(`   Input: ${planned.input}`);
    console.log(`   To pass:`);
    for (const c of planned.checks) console.log(`     - ${c}`);
    console.log(`   Steps:`);
    await page.setContent(cardHtml(planned, index, false));
    await page.waitForTimeout(readingTime(planned));

    await body();

    await page.setContent(cardHtml(planned, index, true));
    await page.waitForTimeout(3_000);
  });
}

// ---------------------------------------------------------------------------------------------
// Helpers for the app

const table = () => page.getByTestId("candidate-table");
const rows = () => table().locator("tbody tr");
const row = (text: string) => rows().filter({ hasText: text });
/** A row by its row number in the file (the first column). */
const fileRow = (n: number) => rows().filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${n}$`) }) });

async function upload(relPath: string) {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles(join(ROOT, relPath));
}

async function pickManager(value: string) {
  await page.getByTestId("manager-select").click();
  await page.getByTestId(`manager-option-${value}`).click();
}

/** Where each column starts once the table is scrolled (Row and Candidate stay put on the left). */
const COLUMN_AT = { start: 0, manager: 380, date: 862, notes: 2400 } as const;

/** Scrolls the table sideways so the columns a step talks about are on screen. */
async function scrollTable(to: keyof typeof COLUMN_AT) {
  await table().evaluate((el, left) => el.scrollTo({ left, behavior: "smooth" }), COLUMN_AT[to]);
  await page.waitForTimeout(700);
}

// ---------------------------------------------------------------------------------------------
// The tests, in the order of plan.ts

walk("sample-lists", async () => {
  await page.goto("/");
  await step("Start screen: drop the weekly CSV export here, or try the sample file");
  await page.getByTestId("try-sample").click();
  await expect(page.getByTestId("results")).toBeVisible();

  await expect(page.getByTestId("type-all")).toContainText("44");
  await expect(rows()).toHaveCount(44);
  await expect(page.getByTestId("file-summary")).toContainText("About this file: 47 rows: 44 candidates · 3 duplicate rows merged");
  await expect(page.getByTestId("file-summary-check")).toHaveText("Every row accounted for");
  await step("About this file: 47 rows, 44 candidates after merging 3 duplicate rows. Every row accounted for", 2000);

  await expect(page.getByTestId("stuck-row")).toHaveCount(21);
  await expect(page.getByTestId("type-stuck")).toContainText("21");
  await expect(rows().first()).toHaveAttribute("data-testid", "stuck-row");
  await expect(rows().nth(20)).toHaveAttribute("data-testid", "stuck-row");
  await expect(rows().nth(21)).not.toHaveAttribute("data-testid", "stuck-row");
  await step("21 stuck candidates, listed first");

  await pickManager("dana wu");
  await expect(page.getByTestId("stuck-row")).toHaveCount(12);
  const kai = page.getByTestId("stuck-row").first();
  await scrollTable("manager");
  await expect(kai).toContainText("Kai Lopez");
  await expect(kai).toContainText("Interview Scheduled");
  await expect(kai).toContainText("20 days");
  await step("Dana Wu's list: 12 stuck. Kai Lopez first: Interview Scheduled, 20 days");

  await scrollTable("date");
  await expect(kai).toContainText("Record the outcome: offer, next round or decline");
  await expect(kai).toContainText("No result recorded since the interview was booked");
  await step("Each row says what to do next and why the candidate is stuck", 2000);
  await scrollTable("start");

  await pickManager("mike torres");
  await expect(page.getByTestId("stuck-row")).toHaveCount(4);
  await step("Mike Torres's list: 4 stuck");

  await pickManager("unassigned");
  await scrollTable("manager");
  await expect(page.getByTestId("stuck-row")).toHaveCount(5);
  for (const r of await page.getByTestId("stuck-row").all()) await expect(r).toContainText("Electrician");
  await step("Unassigned: 5 stuck, all Electrician jobs with no hiring manager in the export");

  await pickManager("dana wu");
  await page.getByTestId("stuck-row").first().click();
  const details = page.getByTestId("candidate-details");
  await expect(details.getByRole("heading", { name: "Kai Lopez" })).toBeVisible();
  for (const text of ["kai.lopez@example.com", "20 days", "Tue 10 Nov 2026", "Dana Wu"]) await expect(details).toContainText(text);
  await step("Clicking a candidate opens everything about them", 2200);
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
});

walk("rules", async () => {
  await page.goto("/");
  await page.getByTestId("try-sample").click();
  await expect(page.getByTestId("type-stuck")).toContainText("21");

  await page.getByTestId("search").fill("assessment completed");
  await scrollTable("manager");
  await expect(row("Lena Smith")).toHaveAttribute("data-testid", "stuck-row");
  await expect(row("Lena Smith")).toContainText("3 days");
  await expect(row("Pia Kim")).toHaveAttribute("data-testid", "waiting-row");
  await expect(row("Pia Kim")).toContainText("2 days");
  await step("Assessment Completed, limit 2 days: Lena Smith (3 days) is stuck, Pia Kim (2 days) is within limit", 2200);

  await page.getByTestId("search").fill("kai brown");
  await expect(row("Kai Brown")).toHaveAttribute("data-testid", "stuck-row");
  await expect(row("Kai Brown")).toContainText("Interview Requested");
  await expect(row("Kai Brown")).toContainText("19 days");
  await step("Interview Requested, limit 3 days: Kai Brown (19 days) is stuck");
  await page.getByTestId("search").fill("");

  await page.getByTestId("type-closed").click();
  await expect(page.getByTestId("type-closed")).toContainText("4");
  await expect(page.getByTestId("closed-row")).toHaveCount(4);
  for (const r of await page.getByTestId("closed-row").all()) await expect(r).toContainText("Rejected");
  await page.getByTestId("type-stuck").click();
  await expect(page.getByTestId("stuck-row").filter({ hasText: "Rejected" })).toHaveCount(0);
  await step("Rejected is never stuck: 4 closed, none of them in the stuck list");
  await page.getByTestId("type-all").click();

  await page.getByTestId("open-settings").click();
  await expect(page.getByText("When is a candidate stuck?")).toBeVisible();
  await step("Settings: the time limit for each status");
  await page.getByRole("button", { name: "One day more for Assessment Completed" }).click();
  await step("Raise Assessment Completed from 2 to 3 days");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("type-stuck")).toContainText("20");
  await page.getByTestId("search").fill("lena smith");
  await scrollTable("manager");
  await expect(row("Lena Smith")).toHaveAttribute("data-testid", "waiting-row");
  await step("Lena Smith (3 days) is now within limit: 21 stuck becomes 20", 2000);
  await page.getByTestId("search").fill("");

  await page.getByTestId("open-settings").click();
  await page.getByRole("button", { name: "Reset" }).click();
  await step("Reset puts every limit back");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("type-stuck")).toContainText("21");
  await step("Back to 21 stuck");
});

walk("gmail", async () => {
  await page.goto("/");
  await page.getByTestId("try-sample").click();
  await expect(page.getByTestId("open-gmail")).toBeDisabled();
  await expect(page.locator("#open-gmail-hint")).toHaveText("Pick a hiring manager to email them their list");
  await step("Send in Gmail is disabled until a hiring manager is picked");

  await pickManager("dana wu");
  await expect(page.getByTestId("open-gmail")).toBeEnabled();
  await step("Pick Dana Wu, then click Send in Gmail");
  const [gmail, download] = await Promise.all([
    context.waitForEvent("page"),
    page.waitForEvent("download"),
    page.getByTestId("open-gmail").click(),
  ]);
  const compose = new URL(gmail.url());
  await gmail.close();
  expect(compose.origin + compose.pathname).toBe("https://mail.google.com/mail/");
  expect(compose.searchParams.get("view")).toBe("cm");
  const subject = compose.searchParams.get("su")!;
  const body = compose.searchParams.get("body")!;
  expect(subject).toBe(`Stuck candidates – ${AS_OF_TEXT}`);
  expect(body.startsWith("Hi Dana,")).toBe(true);
  for (const line of ["- Stuck: 12 (longest wait 20 days)", "- No status date: 2", "- Within limit: 5", "- Closed: 1"]) {
    expect(body).toContain(line);
  }
  expect(body).not.toContain("Kai Lopez");
  expect(download.suggestedFilename()).toBe("Candidates - Dana Wu - 2026-11-30.html");
  await expect(page.getByText("Opened in Gmail for Dana Wu")).toBeVisible();

  // Show what Gmail received, since the compose window opened in another tab.
  await page.evaluate(
    ({ subject, body, file }) => {
      const box = document.createElement("div");
      box.id = "walkthrough-gmail";
      Object.assign(box.style, {
        position: "fixed", inset: "60px 140px auto", zIndex: "2147483646", background: "white", borderRadius: "14px",
        border: "1px solid #d4d4d8", boxShadow: "0 20px 60px rgba(0,0,0,.25)", padding: "24px 28px",
        font: "15px/1.5 -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif", color: "#18181b",
      });
      const h = (tag: string, text: string, css: Partial<CSSStyleDeclaration> = {}) => {
        const el = document.createElement(tag);
        el.textContent = text;
        Object.assign(el.style, css);
        box.appendChild(el);
      };
      h("div", "What Gmail's compose window received", { fontSize: "13px", fontWeight: "600", color: "#0284c7", textTransform: "uppercase", letterSpacing: ".05em" });
      h("div", `Subject: ${subject}`, { fontWeight: "600", margin: "8px 0 10px" });
      h("pre", body, { whiteSpace: "pre-wrap", font: "inherit", background: "#fafafa", border: "1px solid #e4e4e7", borderRadius: "8px", padding: "12px 14px", maxHeight: "360px", overflow: "auto" });
      h("div", `Downloaded at the same time, to drag into the email: ${file}`, { marginTop: "10px", color: "#52525b" });
      document.body.appendChild(box);
    },
    { subject, body, file: download.suggestedFilename() },
  );
  await step("Gmail gets the subject and a summary of Dana's 20 candidates; no candidate is named. Her list downloads to attach", 6000);
  await page.evaluate(() => document.getElementById("walkthrough-gmail")?.remove());
});

walk("export-page", async () => {
  await page.goto("/");
  await page.getByTestId("try-sample").click();
  await pickManager("dana wu");
  await page.getByTestId("type-stuck").click();
  await step("Dana Wu, filter Stuck, then Download page");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-page").click()]);
  expect(download.suggestedFilename()).toBe("Stuck candidates - Dana Wu - 2026-11-30.html");
  const file = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(file);
  expect(readFileSync(file, "utf8").startsWith("<!DOCTYPE html>")).toBe(true);

  await page.goto(`file://${file}`);
  await expect(page.getByTestId("export-title")).toContainText("Stuck candidates – Dana Wu");
  await expect(page.getByTestId("type-stuck")).toHaveAttribute("aria-pressed", "true");
  await expect(rows()).toHaveCount(12);
  await step(`Opened from disk (${download.suggestedFilename()}): Dana Wu's 12 stuck candidates`, 2000);

  await page.getByTestId("type-all").click();
  await expect(rows()).toHaveCount(20);
  await step("Its filters still work: All shows her 20 candidates");
  for (const id of ["open-gmail", "download-page", "open-settings", "load-another"]) await expect(page.getByTestId(id)).toHaveCount(0);
  await step("No app buttons in the downloaded page: it is read-only");
});

walk("search-filters", async () => {
  await page.goto("/");
  await page.getByTestId("try-sample").click();
  await page.getByTestId("search").pressSequentially("lopez", { delay: 80 });
  await expect(rows()).toHaveCount(6);
  await step("\"lopez\": 6 candidates");
  await page.getByTestId("search").pressSequentially(" office", { delay: 80 });
  await expect(rows()).toHaveCount(1);
  await expect(rows().first()).toContainText("Kai Lopez");
  await step("\"lopez office\": every word must match, so only Kai Lopez");
  await page.getByTestId("search").fill("nobody-has-this");
  await expect(table()).toContainText('No candidates match "nobody-has-this".');
  await step("No match says so");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(rows()).toHaveCount(44);

  await pickManager("mike torres");
  await page.getByTestId("type-needsDate").click();
  await expect(page.getByTestId("needs-date-row")).toHaveCount(2);
  await expect(rows()).toHaveCount(2);
  await step("Mike Torres + No status date: his 2 candidates with no date");
  await page.getByTestId("type-closed").click();
  await expect(page.getByTestId("closed-row")).toHaveCount(3);
  await expect(rows()).toHaveCount(3);
  await step("Mike Torres + Closed: his 3 rejected candidates");
});

walk("blank-fields", async () => {
  await upload("samples/messy/blank_fields.csv");
  await expect(page.getByTestId("results")).toBeVisible();
  await expect(rows()).toHaveCount(6);
  await step("The file loads: 6 candidates from 9 rows");
  await expect(page.getByTestId("file-summary")).toContainText(
    "9 rows: 6 candidates · 2 blank rows skipped · 1 row with no name or email left out (row 4)",
  );
  await expect(page.getByTestId("file-summary-check")).toHaveText("Every row accounted for");
  await step("About this file says where the other 3 rows went: 2 blank rows skipped, row 4 (no name or email) left out", 2400);
  await page.getByTestId("file-summary-details").click();
  const notes = page.getByTestId("file-details");
  await expect(notes).toContainText("1 row has no candidate name and no email.");
  await expect(notes).toContainText("row 4");
  await expect(notes).toContainText('1 status the rules don\'t know: "Phone Screen".');
  await step("Details lists every note the tool made about the file, with the rows to look at", 3000);
  await page.keyboard.press("Escape");
  await expect(notes).toBeHidden();

  await pickManager("unassigned");
  await scrollTable("manager");
  await expect(row("Ana Smith")).toHaveAttribute("data-testid", "stuck-row");
  await expect(row("Ana Smith")).toContainText("10 days");
  await step("Ana Smith has no hiring manager: under Unassigned, stuck 10 days");

  await pickManager("all");
  await scrollTable("manager");
  await expect(row("Quinn Santos")).toHaveAttribute("data-testid", "needs-date-row");
  await step("Quinn Santos has no status date: listed under No status date, not dropped");

  await scrollTable("notes");
  await expect(row("Tom Reed")).toHaveAttribute("data-testid", "stuck-row");
  await expect(row("Tom Reed")).toContainText("18 days");
  await expect(row("Tom Reed")).toContainText("No status in the file");
  await step("Tom Reed has a blank status: 7-day rule, 18 days, flagged in Notes");
  await expect(row("Cara Diaz")).toContainText("Phone Screen");
  await expect(row("Cara Diaz")).toContainText("Status not recognised");
  await step("Cara Diaz has \"Phone Screen\", a status the rules don't know: flagged in Notes");
  await scrollTable("start");

  await page.getByTestId("manager-select").click();
  // Four choices; hasText ignores case, so a separate "dana wu" option would also be counted here.
  await expect(page.getByRole("option")).toHaveCount(4);
  await expect(page.getByRole("option").filter({ hasText: "Dana Wu" })).toHaveCount(1);
  await expect(page.getByRole("option").filter({ hasText: "Mike Torres" })).toHaveCount(1);
  await step("\"  dana wu \" and \"Dana Wu\" are one hiring manager", 1800);
  await page.keyboard.press("Escape");
});

walk("dates", async () => {
  await upload("samples/messy/day_first_and_odd_dates.csv");
  await expect(rows()).toHaveCount(8);
  await scrollTable("manager");
  await expect(row("Ada One")).toContainText("Wed 18 Nov 2026");
  await expect(row("Ben Two")).toContainText("Tue 3 Nov 2026");
  await expect(row("Ben Two")).toContainText("27 days");
  await step("18/11/2026 shows the file is day-first, so 03/11/2026 is 3 Nov: 27 days");
  for (const name of ["Cy Three", "Di Four"]) {
    await expect(row(name)).toContainText("Fri 20 Nov 2026");
    await expect(row(name)).toContainText("10 days");
  }
  await step("\"November 20, 2026\" and Excel day number 46346 both read as Fri 20 Nov 2026");
  await expect(row("Gu Seven")).toContainText("Wed 25 Nov 2026");
  await step("The timestamp 2026-11-25T14:30:00Z reads as Wed 25 Nov 2026");

  await page.getByTestId("type-needsDate").click();
  await expect(rows()).toHaveCount(3);
  await scrollTable("notes");
  await expect(row("Ed Five")).toContainText("Status date not readable");
  await expect(row("Ho Eight")).toContainText("Status date not readable");
  await step("\"next Tuesday\" and 31/02/2026: No status date, \"Status date not readable\"");
  await expect(row("Fi Six")).toContainText("Status date is in the future");
  await step("2026-12-25 is after today: No status date, \"Status date is in the future\"", 1800);
});

walk("european", async () => {
  await upload("samples/messy/semicolon_excel_europe.csv");
  await expect(rows()).toHaveCount(2);
  await scrollTable("manager");
  await expect(row("Zoë Müller")).toContainText("Fri 20 Nov 2026");
  await expect(row("Zoë Müller")).toContainText("10 days");
  await expect(row("Zoë Müller")).toContainText("Mike Torres");
  await step("Semicolons, accents and 20.11.2026: Zoë Müller, Mike Torres, stuck 10 days");
  await expect(row("René Duval")).toContainText("Sat 14 Nov 2026");
  await expect(row("René Duval")).toContainText("16 days");
  await step("14.11.2026: René Duval, Offer Sent, stuck 16 days");
});

walk("duplicates", async () => {
  await upload("samples/messy/duplicates.csv");
  await expect(rows()).toHaveCount(4);
  await expect(page.getByTestId("file-summary")).toContainText("6 rows: 4 candidates · 2 duplicate rows merged");
  await step("6 rows become 4 candidates: About this file says 2 duplicate rows merged");
  await scrollTable("notes");
  await expect(row("Hana Lee")).toHaveCount(1);
  await expect(row("Hana Lee")).toContainText("Merged with row 3");
  await step("Hana Lee's two identical rows show once: \"Merged with row 3\"");
  await expect(row("Tara Reyes")).toContainText("Merged with row 5");
  await scrollTable("manager");
  await expect(row("Tara Reyes")).toContainText("Offer Sent");
  await expect(row("Tara Reyes")).toContainText("Tue 24 Nov 2026");
  await step("Tara Reyes's rows disagree: the newest (Offer Sent, 24 Nov) is kept");

  // Each of Lena's rows names the other job under Also applied, so pick them by row number.
  await expect(row("Lena Lee")).toHaveCount(2);
  const lenaOffice = fileRow(7);
  const lenaPlumber = fileRow(6);
  for (const text of ["Lena Lee", "Office Assistant", "Dana Wu", "Assessment Completed"]) await expect(lenaOffice).toContainText(text);
  for (const text of ["Lena Lee", "Plumber", "Mike Torres", "Interview Requested"]) await expect(lenaPlumber).toContainText(text);
  await step("Lena Lee applied for two jobs: both listed, each under its own manager");
  await scrollTable("notes");
  await expect(lenaOffice).toContainText("Plumber (Mike Torres): Interview Requested");
  await expect(lenaPlumber).toContainText("Office Assistant (Dana Wu): Assessment Completed");
  await step("Each of her rows shows the other job under Also applied", 1800);
});

walk("columns", async () => {
  await upload("samples/messy/shuffled_and_extra_columns.csv");
  await expect(rows()).toHaveCount(4);
  await scrollTable("manager");
  await expect(row("Omar Patel")).toContainText("Dana Wu");
  await expect(row("Omar Patel")).toContainText("Assessment Completed");
  await expect(row("Omar Patel")).toContainText("Thu 19 Nov 2026");
  await expect(row("Omar Patel")).toContainText("11 days");
  await step("Shuffled columns are matched by name: Omar Patel, Dana Wu, Assessment Completed, 11 days");
  await expect(row("Lopez, Kai")).toContainText("Plumber");
  await expect(row("Lopez, Kai")).toContainText("Mike Torres");
  await expect(row("Lopez, Kai")).toContainText("10 days");
  await step("\"Lopez, Kai\" has a comma inside the name and stays one candidate");
  await expect(row("Jade Lee")).toHaveAttribute("data-testid", "closed-row");
  await step("Jade Lee (Rejected) is under Closed");
  await scrollTable("notes");
  await expect(table().locator("thead th")).toHaveCount(14);
  await expect(table()).not.toContainText("Indeed");
  await expect(table()).not.toContainText("Called once, no answer");
  await step("The extra Source and Notes columns are left out of the table and break nothing");
  await expect(page.getByTestId("file-summary")).toContainText('columns not used: "Source", "Notes"');
  await step("About this file names the columns not used: Source and Notes", 1800);
});

walk("empty", async () => {
  await upload("samples/messy/empty.csv");
  await expect(page.getByTestId("nothing-to-send")).toBeVisible();
  await expect(page.getByTestId("nothing-to-send")).toContainText("Nothing to send this week");
  await step("Empty file: \"Nothing to send this week\"", 1800);
  await upload("samples/messy/header_only.csv");
  await expect(page.getByTestId("nothing-to-send")).toContainText("Nothing to send this week");
  await step("Header row only: \"Nothing to send this week\"", 1800);
});

walk("wrong-file", async () => {
  await upload("samples/messy/not_a_csv.xlsx");
  await expect(page.getByTestId("failure")).toContainText("This isn't a CSV file");
  await expect(page.getByTestId("failure")).toContainText("CSV");
  await step("An Excel file is refused, with how to save it as CSV", 2200);
  await page.getByRole("button", { name: "Choose another file" }).click();
  await expect(page.getByTestId("dropzone")).toBeVisible();
  await step("Choose another file goes back to the start");
  await page.getByTestId("file-input").setInputFiles(join(ROOT, "samples/messy/missing_status_column.csv"));
  await expect(page.getByTestId("failure")).toContainText("Some columns are missing");
  await expect(page.getByTestId("failure")).toContainText("Status");
  await step("No Status column: \"Some columns are missing\", naming the column", 2200);
});

walk("large", async () => {
  await page.goto("/");
  const start = Date.now();
  await page.getByTestId("file-input").setInputFiles(join(ROOT, "samples/large_12000.csv"));
  await expect(page.getByTestId("results")).toBeVisible();
  const ms = Date.now() - start;
  expect(ms).toBeLessThan(10_000);
  await step(`12,000 rows shown in ${(ms / 1000).toFixed(1)} seconds`);

  await expect(page.getByTestId("type-all")).toContainText("11,610");
  await expect(page.getByTestId("type-stuck")).toContainText("7,941");
  await expect(page.getByTestId("file-summary")).toContainText("12,000 rows: 11,610 candidates · 390 duplicate rows merged");
  await step("About this file: 12,000 rows, 11,610 candidates (390 duplicate rows merged); 7,941 stuck");
  await expect(rows()).toHaveCount(100);
  await expect(page.getByRole("button", { name: "Show all 11,610" })).toBeVisible();
  await table().evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
  await page.waitForTimeout(900);
  await step("The table shows 100 rows at a time, with Show all 11,610");

  await pickManager("priya shah");
  await expect(page.getByTestId("type-all")).toContainText("3,349");
  await expect(page.getByTestId("type-stuck")).toContainText("2,305");
  await step("Priya Shah: 3,349 candidates, 2,305 stuck");
  await page.getByTestId("search").fill("plumber");
  const plumbers = await page.getByTestId("type-all").innerText();
  expect(Number(plumbers.replace(/\D/g, ""))).toBeGreaterThan(0);
  expect(Number(plumbers.replace(/\D/g, ""))).toBeLessThan(3349);
  await expect(rows().first()).toContainText("Plumber");
  await step(`Search on the full file: "plumber" narrows Priya Shah's list (${plumbers.trim().replace(/\s+/g, " ")})`);
});
