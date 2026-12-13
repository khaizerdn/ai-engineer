import { describe, expect, it } from "vitest";
import { base64Url, buildEmailDraft, buildGmailCompose, buildGmailComposeUrl, buildMimeMessage, DEFAULT_RULES, GMAIL_URL_LIMIT, parseRules, summarize } from "@/core";
import defaultRules from "@/rules/default.json";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

describe("email drafts", () => {
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, DEFAULT_RULES));
  const dana = r.managers.find((m) => m.name === "Dana Wu")!;

  it("greets the manager with a summary and names no candidate", () => {
    const d = buildEmailDraft(dana, undefined, { asOf: SAMPLE_AS_OF });
    expect(d.body).toBe(
      [
        "Hi Dana,",
        "",
        "Some candidates are waiting on us. Could you take the next step this week?",
        "",
        "Summary, counted up to Mon 30 Nov 2026:",
        "- Stuck: 12 (longest wait 20 days), waiting on us past their time limit",
        "- No status date: 2, no status date in Discovered, so please check them",
        "",
        "The stuck candidates are waiting at:",
        "- Assessment Completed: 3",
        "- Interview Scheduled: 3",
        "- Offer Sent: 3",
        "- Send Assessment: 3",
        "",
        "The full list, with each candidate's next step, is in the attached page (14 candidates). Open it in your browser.",
        "",
        "Thanks,",
      ].join("\n"),
    );
    const every = [...dana.stuck, ...dana.needsDate, ...dana.waiting, ...dana.closed];
    for (const a of every) {
      expect(d.body).not.toContain(a.name);
      expect(d.html).not.toContain(a.name);
    }
  });

  it("has a short subject with the date", () => {
    expect(buildEmailDraft(dana, undefined, { asOf: SAMPLE_AS_OF }).subject).toBe("Stuck candidates – Mon 30 Nov 2026");
    const unassigned = r.managers.find((m) => m.isUnassigned)!;
    expect(buildEmailDraft(unassigned, undefined, { asOf: SAMPLE_AS_OF }).subject).toBe("Candidates with no hiring manager – Mon 30 Nov 2026");
  });

  it("counts every type in view, and only the types in view", () => {
    const all = [...dana.stuck, ...dana.needsDate, ...dana.waiting, ...dana.closed];
    const d = buildEmailDraft(dana, all);
    for (const line of ["- Stuck: 12 (longest wait 20 days)", "- No status date: 2", "- Within limit: 5", "- Closed: 1"]) expect(d.body).toContain(line);
    expect(d.body).toContain("is in the attached page (20 candidates)");
    expect(d.html).not.toContain("<table");
    expect(d.html!.match(/<li>/g)).toHaveLength(4 + 4);
    // Only the "Stuck" filter: only the stuck count.
    const stuckOnly = buildEmailDraft(dana, dana.stuck);
    expect(stuckOnly.body).toContain("- Stuck: 12");
    expect(stuckOnly.body).not.toContain("No status date:");
    expect(stuckOnly.body).not.toContain("Within limit:");
  });

  it("summarizes from the rows: counts, longest wait and stuck per status", () => {
    const sum = summarize([...dana.stuck, ...dana.needsDate]);
    expect(sum.counts).toEqual([
      { kind: "stuck", count: 12 },
      { kind: "needsDate", count: 2 },
    ]);
    expect(sum.longestWait).toBe(20);
    expect(sum.stuckByStatus.reduce((n, s) => n + s.count, 0)).toBe(12);
    expect(sum.total).toBe(14);
  });

  it("escapes status names from the file in the formatted email", () => {
    const odd = { ...dana.stuck[0]!, status: "<b>Odd & Co</b>" };
    const html = buildEmailDraft({ ...dana, stuck: [odd], needsDate: [] }).html!;
    expect(html).toContain("&lt;b&gt;Odd &amp; Co&lt;/b&gt;");
    expect(html).not.toContain("<b>Odd");
  });

  it("writes a different note for Unassigned candidates", () => {
    const d = buildEmailDraft(r.managers.find((m) => m.isUnassigned)!);
    expect(d.body).toContain("no hiring manager");
    expect(d.body.startsWith("Hi,")).toBe(true);
  });

  it("says so when nobody is stuck", () => {
    const empty = { ...dana, stuck: [], needsDate: [] };
    const body = buildEmailDraft(empty).body;
    expect(body).toContain("nobody on your list is stuck");
    expect(body).not.toContain("attached page");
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
  it("fit in one link however many candidates a manager has: the email is only a summary", () => {
    const big = ok(runFile("samples/large_12000.csv", SAMPLE_AS_OF, DEFAULT_RULES));
    const m = big.managers[0]!;
    const rows = [...m.stuck, ...m.needsDate, ...m.waiting, ...m.closed];
    const { url } = buildGmailCompose(m, rows, SAMPLE_AS_OF);
    expect(url.length).toBeLessThanOrEqual(GMAIL_URL_LIMIT);
    const params = new URL(url).searchParams;
    expect(params.get("su")).toBe("Stuck candidates – Mon 30 Nov 2026");
    const body = params.get("body")!;
    expect(body).toContain(`attached page (${rows.length.toLocaleString("en-US")} candidates)`);
    expect(body.trim().endsWith("Thanks,")).toBe(true);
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
