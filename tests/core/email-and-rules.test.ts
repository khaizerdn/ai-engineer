import { describe, expect, it } from "vitest";
import { base64Url, buildEmailDraft, buildGmailCompose, buildGmailComposeUrl, buildMimeMessage, DEFAULT_RULES, GMAIL_URL_LIMIT, parseRules } from "@/core";
import defaultRules from "@/rules/default.json";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

describe("email drafts", () => {
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
  const dana = r.managers.find((m) => m.name === "Dana Wu")!;

  it("greets the manager and lists every stuck candidate with days and next step", () => {
    const d = buildEmailDraft(dana);
    expect(Object.keys(d)).toEqual(["body", "html"]); // no subject unless a date is given
    expect(d.body.startsWith("Hi Dana,")).toBe(true);
    expect(d.body).toContain("1. Kai Lopez - Office Assistant");
    expect(d.body).toContain("Interview Scheduled since Tue 10 Nov 2026: 20 days");
    expect(d.body).toContain("Next: Record the outcome");
    for (const a of dana.stuck) expect(d.body).toContain(a.name);
    expect(d.body).toContain("Quinn Santos"); // no status date section
    expect(d.body.trim().endsWith("Thanks,")).toBe(true); // no sign-off name
  });

  it("has a short subject with the date", () => {
    expect(buildEmailDraft(dana, undefined, { asOf: SAMPLE_AS_OF }).subject).toBe("Stuck candidates – Mon 30 Nov 2026");
    const unassigned = r.managers.find((m) => m.isUnassigned)!;
    expect(buildEmailDraft(unassigned, undefined, { asOf: SAMPLE_AS_OF }).subject).toBe("Candidates with no hiring manager – Mon 30 Nov 2026");
  });

  it("has one section per type in the text, and one formatted table per type", () => {
    const all = [...dana.stuck, ...dana.needsDate, ...dana.waiting, ...dana.closed];
    const html = buildEmailDraft(dana, all).html!;
    expect(html.match(/<table/g)).toHaveLength(4);
    for (const title of ["Stuck (12)", "No status date (2)", "Within limit (5)", "Closed (1)"]) expect(html).toContain(`<b>${title}</b>`);
    for (const col of ["Candidate", "Email", "Job title", "Status", "Status date", "Days waiting", "Next action", "Why"]) expect(html).toContain(`>${col}</th>`);
    expect(html).toContain(">Kai Lopez</td>");
    expect(html).toContain(">Tue 10 Nov 2026</td>");
    expect(html).toContain(">20 days</td>");
    const body = buildEmailDraft(dana, all).body;
    for (const title of ["STUCK (12)", "NO STATUS DATE (2)", "WITHIN LIMIT (5)", "CLOSED (1)"]) expect(body).toContain(title);
    // Only the "Stuck" filter: one table.
    const stuckOnly = buildEmailDraft(dana, dana.stuck);
    expect(stuckOnly.html!.match(/<table/g)).toHaveLength(1);
    expect(stuckOnly.body).not.toContain("Quinn Santos");
  });

  it("escapes text from the file in the formatted email", () => {
    const odd = { ...dana.stuck[0], name: "<b>Ann & Co</b>" };
    const html = buildEmailDraft({ ...dana, stuck: [odd], needsDate: [] }).html!;
    expect(html).toContain("&lt;b&gt;Ann &amp; Co&lt;/b&gt;");
    expect(html).not.toContain("<b>Ann");
  });

  it("mentions a candidate's other applications", () => {
    const d = buildEmailDraft(dana);
    expect(d.body).toContain("Also applied: Plumber (Mike Torres)");
  });

  it("writes a different note for Unassigned candidates", () => {
    const d = buildEmailDraft(r.managers.find((m) => m.isUnassigned)!);
    expect(d.body).toContain("no hiring manager");
    expect(d.body.startsWith("Hi,")).toBe(true);
  });

  it("says so when nobody is stuck", () => {
    const empty = { ...dana, stuck: [], needsDate: [] };
    expect(buildEmailDraft(empty).body).toContain("nobody on your list is stuck");
  });
});

describe("rules file", () => {
  it("the built-in rules are valid", () => {
    expect(parseRules(defaultRules).ok).toBe(true);
  });
  it("explains a broken rules file in plain English", () => {
    const broken = structuredClone(defaultRules) as { statuses: { stuckAfterDays?: number }[] };
    delete broken.statuses[0].stuckAfterDays;
    const res = parseRules(broken);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toContain('"New candidate" needs either');
  });
});

describe("Gmail compose links", () => {
  it("fill in only the email text", () => {
    const draft = { body: "Hi Zoë,\n\n1. A & B #2 ?x=1\nThanks," };
    const { url, bodyIncluded } = buildGmailComposeUrl(draft);
    expect(bodyIncluded).toBe(true);
    expect(url.startsWith("https://mail.google.com/mail/?view=cm&fs=1")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("body")).toBe(draft.body);
    expect(params.has("to")).toBe(false);
    expect(params.has("su")).toBe(false);
  });
  it("open an empty email when the text is too long for a link", () => {
    const { url, bodyIncluded } = buildGmailComposeUrl({ body: "x".repeat(GMAIL_URL_LIMIT) });
    expect(bodyIncluded).toBe(false);
    expect(url).toBe("https://mail.google.com/mail/?view=cm&fs=1");
  });
  it("carry a subject when there is one", () => {
    const { url } = buildGmailComposeUrl({ subject: "Stuck candidates – Mon 30 Nov 2026", body: "Hi" });
    expect(new URL(url).searchParams.get("su")).toBe("Stuck candidates – Mon 30 Nov 2026");
    expect(new URL(url).searchParams.get("body")).toBe("Hi");
  });
  it("list as many candidates as fit when a manager has too many for one link", () => {
    const big = ok(runFile("samples/large_12000.csv", SAMPLE_AS_OF, DEFAULT_RULES));
    const m = big.managers[0];
    const rows = [...m.stuck, ...m.needsDate];
    const { url, listed, total } = buildGmailCompose(m, rows, SAMPLE_AS_OF);
    expect(total).toBe(rows.length);
    expect(listed).toBeGreaterThan(5);
    expect(listed).toBeLessThan(total);
    expect(url.length).toBeLessThanOrEqual(GMAIL_URL_LIMIT);
    const body = new URL(url).searchParams.get("body")!;
    expect(body).toContain(`${(total - listed).toLocaleString("en-US")} more candidates: see the attached page (open it in your browser).`);
    expect(body.trim().endsWith("Thanks,")).toBe(true);
  });
  it("fit the sample's longest email (Dana Wu, every type) in full", () => {
    const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
    const dana = r.managers.find((m) => m.name === "Dana Wu")!;
    const all = [...dana.stuck, ...dana.needsDate, ...dana.waiting, ...dana.closed];
    const res = buildGmailCompose(dana, all, SAMPLE_AS_OF);
    expect(res.listed).toBe(all.length);
  });
  it("fit the sample's longest stuck email (Dana Wu) in full", () => {
    const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
    const dana = r.managers.find((m) => m.name === "Dana Wu")!;
    expect(buildGmailComposeUrl(buildEmailDraft(dana)).bodyIncluded).toBe(true);
  });
});

describe("Gmail API messages", () => {
  it("are plain-text UTF-8 with CRLF line endings and no To: or Subject: line", () => {
    const gmail = buildMimeMessage({ body: "Zoë\nTo: someone" });
    expect(gmail).toContain("Content-Type: text/plain; charset=UTF-8\r\n");
    expect(gmail.endsWith("\r\n\r\nZoë\r\nTo: someone\r\n")).toBe(true);
    expect(gmail.split("\r\n\r\n")[0]).not.toMatch(/^(To|Subject):/m);
  });
  it("carry the subject as an encoded header", () => {
    const gmail = buildMimeMessage({ subject: "Stuck candidates – Mon 30 Nov 2026", body: "Hi" });
    const header = gmail.split("\r\n").find((l) => l.startsWith("Subject: "))!;
    const encoded = header.match(/^Subject: =\?UTF-8\?B\?(.+)\?=$/)![1];
    expect(Buffer.from(encoded, "base64").toString("utf8")).toBe("Stuck candidates – Mon 30 Nov 2026");
  });
  it("carry the formatted email next to the plain text when there is one", () => {
    const gmail = buildMimeMessage({ body: "Hi", html: "<p>Hi</p>" });
    expect(gmail).toMatch(/^MIME-Version: 1.0\r\nContent-Type: multipart\/alternative; boundary="/);
    expect(gmail).toContain("Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\nHi\r\n");
    expect(gmail).toContain("Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n<p>Hi</p>\r\n");
  });
  it("encode as URL-safe base64 that decodes back to the same UTF-8 text", () => {
    const text = "Zoë ✓ ??>>~~ end";
    const encoded = base64Url(text);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(encoded, "base64url").toString("utf8")).toBe(text);
  });
});
