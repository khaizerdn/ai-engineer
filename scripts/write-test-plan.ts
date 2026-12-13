/**
 * Writes evidence/TEST_PLAN.md from tests/walkthrough/plan.ts, the same definitions the recorded
 * walkthrough shows on screen before each test. Run by npm run test:walkthrough, before the tests.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { AS_OF_TEXT, PLAN } from "../tests/walkthrough/plan";

const lines = [
  "# End-to-end test plan",
  "",
  "Each test is defined here before it runs. The recorded walkthrough shows the same text on a card before the",
  "test starts, then a green card only when every check below has passed.",
  "",
  `- **Run it:** \`npm run test:walkthrough\` (production build, Chromium, about 5 minutes).`,
  "- **Recording:** `evidence/recording/e2e-walkthrough.webm` (opens in any browser).",
  "- **Output:** `evidence/walkthrough-tests.txt`.",
  `- **Days are counted up to ${AS_OF_TEXT}**, the day the sample was exported, so the numbers never change.`,
  "",
  "| # | Test | Requirement in the brief |",
  "|---|---|---|",
  ...PLAN.map((t, i) => `| ${i + 1} | [${t.title}](#${i + 1}-${slug(t.title)}) | ${t.requirement.replace(/\|/g, "\\|")} |`),
  "",
];

PLAN.forEach((t, i) => {
  lines.push(`## ${i + 1}. ${t.title}`, "", t.about, "", `- **Requirement:** ${t.requirement}`, `- **Input:** ${t.input}`, "", "**To pass, all of these must be true:**", "");
  for (const c of t.checks) lines.push(`- [ ] ${c}`);
  lines.push("");
});

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().replace(/\s+/g, "-");
}

writeFileSync(join(__dirname, "..", "evidence", "TEST_PLAN.md"), lines.join("\n"));
console.log(`evidence/TEST_PLAN.md: ${PLAN.length} tests`);
