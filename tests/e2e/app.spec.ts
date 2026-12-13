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

  test("sample file: one list per manager, copy and download the email", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Nothing is uploaded")).toBeVisible();
    await page.screenshot({ path: join(SHOTS, "01-start.png"), fullPage: true });

    await page.getByTestId("try-sample").click();
    await expect(page.getByTestId("summary")).toContainText("21 stuck candidates");

    // Dana Wu's tab is first: 12 stuck and 2 with no date.
    await expect(page.getByTestId("stuck-row")).toHaveCount(12);
    await expect(page.getByTestId("needs-date-row")).toHaveCount(2);
    await expect(page.getByTestId("stuck-row").first()).toContainText("Kai Lopez");
    await expect(page.getByTestId("stuck-row").first()).toContainText("20 days");
    await page.screenshot({ path: join(SHOTS, "02-sample-dana-wu.png"), fullPage: true });

    // Without a Google client ID, only the per-manager Gmail link is offered.
    await expect(page.getByTestId("gmail-all-drafts")).toHaveCount(0);

    // "Open in Gmail" opens Gmail's compose window with the email filled in.
    await page.context().route("https://mail.google.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>Gmail stub</title>" }),
    );
    const [gmail] = await Promise.all([page.context().waitForEvent("page"), page.getByTestId("open-gmail").first().click()]);
    const compose = new URL(gmail.url());
    expect(compose.origin + compose.pathname).toBe("https://mail.google.com/mail/");
    expect(compose.searchParams.get("view")).toBe("cm");
    expect(compose.searchParams.get("su")).toContain("Stuck candidates for Dana Wu");
    expect(compose.searchParams.get("body")).toContain("Kai Lopez");
    await gmail.close();

    await page.getByTestId("copy-email").first().click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("Hi Dana,");
    expect(copied).toContain("Kai Lopez");

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-eml").first().click()]);
    expect(download.suggestedFilename()).toMatch(/Dana Wu.*\.eml$/);
    const eml = readFileSync((await download.path())!, "utf8");
    expect(eml).toContain("X-Unsent: 1");
    expect(eml).toContain("Subject: Stuck candidates for Dana Wu");

    await page.getByTestId("manager-tab-unassigned").click();
    await expect(page.getByTestId("stuck-row")).toHaveCount(5);
    await page.screenshot({ path: join(SHOTS, "03-sample-unassigned.png"), fullPage: true });

    const report = page.getByTestId("data-report");
    await report.scrollIntoViewIfNeeded();
    await expect(page.getByTestId("reconciliation")).toContainText("47 rows");
    await expect(report).toContainText("Rosa Lopez");
    await report.screenshot({ path: join(SHOTS, "04-sample-data-report.png") });
  });

  test("messy file: lists still appear and every problem is explained", async ({ page }) => {
    await upload(page, "samples/messy/blank_fields.csv");
    await expect(page.getByTestId("summary")).toBeVisible();
    const report = page.getByTestId("data-report");
    await expect(report).toContainText("no candidate name and no email");
    await expect(report).toContainText("Phone Screen");
    await expect(page.getByTestId("reconciliation")).toContainText("9 rows");
    await page.screenshot({ path: join(SHOTS, "05-messy-blank-fields.png"), fullPage: true });
  });

  test("columns in another order with extra columns", async ({ page }) => {
    await upload(page, "samples/messy/shuffled_and_extra_columns.csv");
    await expect(page.getByTestId("summary")).toBeVisible();
    await expect(page.getByTestId("data-report")).toContainText("Source");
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
    await expect(page.getByTestId("summary")).toBeVisible();
    const ms = Date.now() - start;
    console.log(`12,000-row file shown in ${ms} ms`);
    expect(ms).toBeLessThan(10_000);
    // Long lists are capped so the page stays fast.
    expect(await page.getByTestId("stuck-row").count()).toBeLessThanOrEqual(100);
    await expect(page.getByTestId("reconciliation")).toContainText("12,000 rows");
    await page.screenshot({ path: join(SHOTS, "10-large-file.png") });
  });
});
