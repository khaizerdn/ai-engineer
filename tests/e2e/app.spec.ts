import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const SHOTS = join(ROOT, "evidence", "screenshots");

async function upload(page: Page, relPath: string) {
  await page.goto("/");
  await page.getByTestId("file-input").setInputFiles(join(ROOT, relPath));
}

test.describe("stuck candidates page", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("sample file: one table, manager dropdown, type filter, Gmail and exported page", async ({ page }) => {
    // Days are always counted up to today; pin "today" to the Monday the sample was exported.
    await page.clock.setFixedTime(new Date("2026-11-30T12:00:00"));
    await page.goto("/");
    await expect(page.getByText("Nothing is uploaded")).toBeVisible();
    await page.screenshot({ path: join(SHOTS, "01-start.png"), fullPage: true });

    await page.getByTestId("try-sample").click();
    await expect(page.getByTestId("results")).toBeVisible();
    // The page is the filter row, one "About this file" line and the table: no title bar, no date box.
    await expect(page.getByText("Count days up to")).toHaveCount(0);
    await expect(page.getByTestId("file-summary")).toContainText("About this file: 47 rows: 44 candidates · 3 duplicate rows merged");
    await expect(page.getByTestId("file-summary-check")).toHaveText("Every row accounted for");
    await expect(page.getByTestId("open-settings")).toBeVisible();
    await expect(page.getByTestId("load-another")).toBeVisible();

    // Opens on every candidate in the file: All managers + "All", 44 applications after merging duplicates, stuck first.
    await expect(page.getByTestId("manager-select")).toContainText("All managers");
    await expect(page.getByTestId("type-all")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("type-action")).toHaveCount(0);
    await expect(page.getByTestId("candidate-table").locator("tbody tr")).toHaveCount(44);
    await expect(page.getByTestId("stuck-row")).toHaveCount(21);
    await expect(page.getByTestId("candidate-table").locator("tbody tr").first()).toHaveAttribute("data-testid", "stuck-row");
    // Emailing needs a manager: the button is greyed out with a hint until one is picked.
    await expect(page.getByTestId("open-gmail")).toBeDisabled();
    await expect(page.locator("#open-gmail-hint")).toHaveText("Pick a hiring manager to email them their list");
    // The whole table can still be downloaded.
    const [everyone] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-page").click()]);
    expect(everyone.suggestedFilename()).toBe("Candidates - All managers - 2026-11-30.html");
    // The exported page works like this one: dropdown, filters and table, opened straight from the file.
    const everyonePath = test.info().outputPath(everyone.suggestedFilename());
    await everyone.saveAs(everyonePath);
    const exported = await page.context().newPage();
    await exported.goto(`file://${everyonePath}`);
    const exportedRows = exported.getByTestId("candidate-table").locator("tbody tr");
    await expect(exportedRows).toHaveCount(44);
    await expect(exported.getByTestId("type-stuck")).toContainText("21");
    await exported.getByTestId("manager-select").click();
    await exported.getByTestId("manager-option-mike torres").click();
    await exported.getByTestId("type-needsDate").click();
    await expect(exportedRows).toHaveCount(2);
    await exported.screenshot({ path: join(SHOTS, "11-exported-page.png") });
    await exported.close();
    await page.screenshot({ path: join(SHOTS, "02-sample-all.png"), fullPage: true });

    // Choose Dana Wu: 12 stuck, 2 with no date, 5 within limit, 1 closed, and her email buttons appear.
    await page.getByTestId("manager-select").click();
    await page.getByTestId("manager-option-dana wu").click();
    await expect(page.getByTestId("candidate-table").locator("tbody tr")).toHaveCount(20);
    await expect(page.getByTestId("download-eml")).toHaveCount(0);
    await expect(page.getByTestId("stuck-row")).toHaveCount(12);
    await expect(page.getByTestId("needs-date-row")).toHaveCount(2);
    await expect(page.getByTestId("stuck-row").first()).toContainText("Kai Lopez");
    await expect(page.getByTestId("stuck-row").first()).toContainText("20 days");
    // Email, Status date and Assessment score each have their own column.
    const headers = page.getByTestId("candidate-table").locator("thead th");
    await expect(headers).toContainText(["Row", "Candidate", "Email", "Job title", "Hiring manager", "Type", "Status", "Status date", "Days waiting"]);
    await expect(page.getByTestId("candidate-table").locator("thead")).toContainText("Assessment score");
    await expect(page.getByTestId("stuck-row").first()).toContainText("kai.lopez@example.com");
    await expect(page.getByTestId("stuck-row").first()).toContainText("Tue 10 Nov 2026");
    await page.screenshot({ path: join(SHOTS, "02-sample-dana-wu.png"), fullPage: true });

    // Without a Google client ID, only the per-manager Gmail link is offered.
    await expect(page.getByTestId("gmail-all-drafts")).toHaveCount(0);

    // "Send in Gmail" opens Gmail's compose window with a short subject and a summary: counts per
    // type, no candidate names. The list itself downloads as the page, to drag into the email.
    await page.context().route("https://mail.google.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>Gmail stub</title>" }),
    );
    await expect(page.getByTestId("open-gmail")).toHaveText("Send in Gmail");
    const [gmail, listPage] = await Promise.all([
      page.context().waitForEvent("page"),
      page.waitForEvent("download"),
      page.getByTestId("open-gmail").click(),
    ]);
    const compose = new URL(gmail.url());
    expect(compose.origin + compose.pathname).toBe("https://mail.google.com/mail/");
    expect(compose.searchParams.get("view")).toBe("cm");
    expect(compose.searchParams.get("su")).toBe("Stuck candidates – Mon 30 Nov 2026");
    const body = compose.searchParams.get("body")!;
    expect(body.startsWith("Hi Dana,")).toBe(true);
    for (const line of ["- Stuck: 12 (longest wait 20 days)", "- No status date: 2", "- Within limit: 5", "- Closed: 1"]) expect(body).toContain(line);
    expect(body).toContain("attached page (20 candidates)");
    expect(body).not.toContain("Kai Lopez");
    expect(compose.searchParams.has("to")).toBe(false);
    expect(listPage.suggestedFilename()).toBe("Candidates - Dana Wu - 2026-11-30.html");
    await gmail.close();
    await expect(page.getByText("Opened in Gmail for Dana Wu")).toBeVisible();

    // "Download page" saves Dana Wu's candidates as a page that opens on the filter on screen: Stuck.
    await expect(page.getByTestId("copy-email")).toHaveCount(0);
    await page.getByTestId("type-stuck").click();
    const [saved] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-page").click()]);
    expect(saved.suggestedFilename()).toBe("Stuck candidates - Dana Wu - 2026-11-30.html");
    const savedPath = test.info().outputPath(saved.suggestedFilename());
    await saved.saveAs(savedPath);
    expect(readFileSync(savedPath, "utf8").startsWith("<!DOCTYPE html>")).toBe(true);
    // The page is the app's own screen, read-only: one manager, so no dropdown; it opens on Stuck.
    const danaPage = await page.context().newPage();
    await danaPage.goto(`file://${savedPath}`);
    await expect(danaPage.getByTestId("export-title")).toContainText("Stuck candidates – Dana Wu");
    await expect(danaPage.getByTestId("manager-select")).toHaveCount(0);
    await expect(danaPage.getByTestId("type-stuck")).toHaveAttribute("aria-pressed", "true");
    await expect(danaPage.getByTestId("candidate-table").locator("tbody tr")).toHaveCount(12);
    await danaPage.getByTestId("type-all").click();
    await expect(danaPage.getByTestId("candidate-table").locator("tbody tr")).toHaveCount(20);
    for (const app of ["download-page", "open-gmail", "open-settings", "load-another", "file-summary"]) {
      await expect(danaPage.getByTestId(app)).toHaveCount(0);
    }
    await danaPage.close();
    await page.getByTestId("type-all").click();

    // Choose another manager from the dropdown.
    await page.getByTestId("manager-select").click();
    await page.getByTestId("manager-option-unassigned").click();
    await expect(page.getByTestId("stuck-row")).toHaveCount(5);
    await expect(page.getByTestId("needs-date-row")).toHaveCount(1);
    await expect(page.getByText("no hiring manager in the export")).toHaveCount(0);
    await page.screenshot({ path: join(SHOTS, "03-sample-unassigned.png"), fullPage: true });

    // Filters combine: Mike Torres + "No status date" shows his 2 candidates with no date.
    await page.getByTestId("manager-select").click();
    await page.getByTestId("manager-option-mike torres").click();
    await page.getByTestId("type-needsDate").click();
    await expect(page.getByTestId("needs-date-row")).toHaveCount(2);
    await expect(page.getByTestId("stuck-row")).toHaveCount(0);

    // "Closed" lists Mike's 3 rejected candidates; "Within limit" lists the 5 still inside their limit.
    await page.getByTestId("type-closed").click();
    await expect(page.getByTestId("closed-row")).toHaveCount(3);
    await page.getByTestId("type-waiting").click();
    await expect(page.getByTestId("waiting-row")).toHaveCount(5);

    // Settings opens from its icon; "Load another file" goes back to the start screen.
    await page.getByTestId("open-settings").click();
    await expect(page.getByText("When is a candidate stuck?")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByTestId("load-another").click();
    await expect(page.getByText("Nothing is uploaded")).toBeVisible();
  });

  test("search narrows the table; the toolbar has two rows", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("try-sample").click();
    const rows = page.getByTestId("candidate-table").locator("tbody tr");
    await expect(rows).toHaveCount(44);

    // Layout (1280px wide): search under the dropdown and filters, exactly as wide as the two;
    // Settings and upload under Send in Gmail, right-aligned with it.
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    const [select, search, gmail, settings, upload] = await Promise.all(
      ["manager-select", "search", "open-gmail", "open-settings", "load-another"].map(box),
    );
    const filters = (await page.getByRole("group", { name: "Show" }).boundingBox())!;
    expect(search.y).toBeGreaterThan(select.y + select.height);
    expect(Math.abs(search.x - select.x)).toBeLessThan(1);
    expect(Math.abs(search.x + search.width - (filters.x + filters.width))).toBeLessThan(1);
    expect(settings.y).toBeGreaterThan(gmail.y + gmail.height);
    expect(Math.abs(upload.x + upload.width - (gmail.x + gmail.width))).toBeLessThan(1);

    // Every word must match, in any column; the filter counts follow the search.
    await page.getByTestId("search").fill("lopez");
    await expect(rows).toHaveCount(6);
    await expect(page.getByTestId("type-stuck")).toContainText("5");
    await page.getByTestId("search").fill("lopez office");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Kai Lopez");
    await page.getByTestId("search").fill("nobody-has-this");
    await expect(page.getByTestId("candidate-table")).toContainText('No candidates match "nobody-has-this".');

    // The clear button and Escape both reset it.
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(rows).toHaveCount(44);
    await page.getByTestId("search").fill("kai");
    await page.getByTestId("search").press("Escape");
    await expect(rows).toHaveCount(44);
  });

  test("the downloaded page is identical to the web page", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-30T12:00:00"));
    await page.goto("/");
    await page.getByTestId("try-sample").click();
    await page.getByTestId("type-stuck").click();

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-page").click()]);
    const file = test.info().outputPath(download.suggestedFilename());
    await download.saveAs(file);
    const copy = await page.context().newPage();
    await copy.setViewportSize(page.viewportSize()!);
    await copy.goto(`file://${file}`);

    // Same filters and counts, same rows in the same order, cell for cell.
    const filters = (p: Page) => p.getByRole("group", { name: "Show" }).innerText();
    const table = (p: Page) => p.getByTestId("candidate-table").locator("table").innerText();
    await expect(copy.getByTestId("candidate-table")).toBeVisible();
    expect(await filters(copy)).toBe(await filters(page));
    expect(await table(copy)).toBe(await table(page));

    // Same look: the first row is pixel for pixel the same.
    const row = (p: Page) => p.getByTestId("candidate-table").locator("tbody tr").first().screenshot({ animations: "disabled" });
    expect((await row(copy)).equals(await row(page))).toBe(true);

    // Same behaviour: the manager dropdown narrows the table, and a row opens the same details.
    for (const p of [page, copy]) {
      await p.getByTestId("manager-select").click();
      await p.getByTestId("manager-option-dana wu").click();
    }
    expect(await table(copy)).toBe(await table(page));
    for (const p of [page, copy]) await p.getByTestId("stuck-row").first().click();
    const details = (p: Page) => p.getByTestId("candidate-details").innerText();
    await expect(copy.getByTestId("candidate-details")).toBeVisible();
    expect(await details(copy)).toBe(await details(page));
    await copy.close();
  });

  test("clicking a candidate opens a modal with everything about them", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-30T12:00:00"));
    await page.goto("/");
    await page.getByTestId("try-sample").click();
    await page.getByTestId("manager-select").click();
    await page.getByTestId("manager-option-dana wu").click();

    await page.getByTestId("stuck-row").first().click();
    const details = page.getByTestId("candidate-details");
    await expect(details).toBeVisible();
    await expect(details.getByRole("heading", { name: "Kai Lopez" })).toBeVisible();
    for (const text of ["kai.lopez@example.com", "Stuck", "20 days", "Tue 10 Nov 2026", "Dana Wu", "Job title", "Assessment score"]) {
      await expect(details).toContainText(text);
    }
    await details.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.screenshot({ path: join(SHOTS, "12-candidate-details.png") });
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();

    // Keyboard: focus a row and press Enter.
    await page.getByTestId("stuck-row").nth(1).focus();
    await page.keyboard.press("Enter");
    await expect(details).toBeVisible();
    await details.getByRole("button", { name: "Close" }).click();
    await expect(details).toBeHidden();
  });

  test("messy file: the table still appears and odd rows are flagged", async ({ page }) => {
    await upload(page, "samples/messy/blank_fields.csv");
    await expect(page.getByTestId("results")).toBeVisible();
    // 9 rows: 2 blank and 1 with no name or email are left out, 6 applications listed.
    const table = page.getByTestId("candidate-table");
    await expect(table.locator("tbody tr")).toHaveCount(6);
    await expect(table).toContainText("Phone Screen");
    await expect(table).toContainText("Status not recognised");
    // The rows not in the table are explained, not dropped silently; Details lists every note.
    await expect(page.getByTestId("file-summary")).toContainText(
      "9 rows: 6 candidates · 2 blank rows skipped · 1 row with no name or email left out (row 4)",
    );
    await page.getByTestId("file-summary-details").click();
    const details = page.getByTestId("file-details");
    await expect(details).toContainText("1 row has no candidate name and no email.");
    await expect(details).toContainText('1 status the rules don\'t know: "Phone Screen".');
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();
    await page.screenshot({ path: join(SHOTS, "05-messy-blank-fields.png"), fullPage: true });
  });

  test("columns in another order with extra columns", async ({ page }) => {
    await upload(page, "samples/messy/shuffled_and_extra_columns.csv");
    await expect(page.getByTestId("results")).toBeVisible();
    await expect(page.getByTestId("file-summary")).toContainText('columns not used: "Source", "Notes"');
    await expect(page.getByTestId("candidate-table").locator("tbody tr")).toHaveCount(4);
    await page.screenshot({ path: join(SHOTS, "06-messy-shuffled-columns.png"), fullPage: true });
  });

  test("empty file says there is nothing to send", async ({ page }) => {
    await upload(page, "samples/messy/empty.csv");
    await expect(page.getByTestId("nothing-to-send")).toBeVisible();
    await page.screenshot({ path: join(SHOTS, "07-empty-file.png"), fullPage: true });
  });

  test("an Excel file gets a plain-English explanation", async ({ page }) => {
    await upload(page, "samples/messy/not_a_csv.xlsx");
    await expect(page.getByTestId("failure")).toContainText("CSV");
    await page.screenshot({ path: join(SHOTS, "08-wrong-file-type.png"), fullPage: true });
  });

  test("a missing column gets a plain-English explanation", async ({ page }) => {
    await upload(page, "samples/messy/missing_status_column.csv");
    await expect(page.getByTestId("failure")).toContainText("Status");
    await page.screenshot({ path: join(SHOTS, "09-missing-column.png"), fullPage: true });
  });

  test("12,000-row file loads and stays usable", async ({ page }) => {
    const start = Date.now();
    await upload(page, "samples/large_12000.csv");
    await expect(page.getByTestId("results")).toBeVisible();
    const ms = Date.now() - start;
    console.log(`12,000-row file shown in ${ms} ms`);
    expect(ms).toBeLessThan(10_000);
    // Long lists are capped so the page stays fast.
    expect(await page.getByTestId("stuck-row").count()).toBeLessThanOrEqual(100);
    await expect(page.getByTestId("type-all")).toContainText("11,610");
    await page.screenshot({ path: join(SHOTS, "10-large-file.png") });
  });
});
