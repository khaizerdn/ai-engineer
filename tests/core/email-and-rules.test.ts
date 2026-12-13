import { describe, expect, it } from "vitest";
import { buildEmailDraft, buildEml, DEFAULT_RULES, parseRules } from "@/core";
import defaultRules from "@/rules/default.json";
import { ok, runFile, SAMPLE_AS_OF } from "./helpers";

describe("email drafts", () => {
  const rules = { ...DEFAULT_RULES, managerEmails: { "Dana Wu": "dana@example.com" } };
  const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, rules));
  const dana = r.managers.find((m) => m.name === "Dana Wu")!;

  it("addresses the manager and lists every stuck candidate with days and next step", () => {
    const d = buildEmailDraft(dana, SAMPLE_AS_OF, { senderName: "Pat" });
    expect(d.to).toBe("dana@example.com");
    expect(d.subject).toBe("Stuck candidates for Dana Wu - Mon 30 Nov 2026");
    expect(d.body.startsWith("Hi Dana,")).toBe(true);
    expect(d.body).toContain("1. Kai Lopez - Office Assistant");
    expect(d.body).toContain("waiting 20 days");
    expect(d.body).toContain("Next: Record the outcome");
    for (const a of dana.stuck) expect(d.body).toContain(a.name);
    expect(d.body).toContain("Quinn Santos"); // no status date section
    expect(d.body.trim().endsWith("Pat")).toBe(true);
  });

  it("mentions a candidate's other applications", () => {
    const d = buildEmailDraft(dana, SAMPLE_AS_OF);
    expect(d.body).toContain("Also applied: Plumber (Mike Torres)");
  });

  it("writes a different note for Unassigned candidates", () => {
    const d = buildEmailDraft(r.managers.find((m) => m.isUnassigned)!, SAMPLE_AS_OF);
    expect(d.subject).toContain("no hiring manager");
    expect(d.body.startsWith("Hi,")).toBe(true);
  });

  it("says so when nobody is stuck", () => {
    const empty = { ...dana, stuck: [], needsDate: [] };
    expect(buildEmailDraft(empty, SAMPLE_AS_OF).body).toContain("nobody on your list is stuck");
  });
});

describe(".eml files", () => {
  it("open as unsent drafts with CRLF line endings", () => {
    const eml = buildEml({ to: "dana@example.com", subject: "Hello", body: "a\nb" });
    expect(eml).toContain("To: dana@example.com\r\n");
    expect(eml).toContain("X-Unsent: 1\r\n");
    expect(eml.endsWith("\r\n\r\na\r\nb\r\n")).toBe(true);
  });
  it("cannot be broken by line breaks hidden in a name", () => {
    const eml = buildEml({ to: "x@example.com\r\nBcc: evil@example.com", subject: "Hi\r\nBcc: evil@example.com", body: "" });
    expect(eml).not.toMatch(/^Bcc:/m);
  });
  it("encodes non-English characters in the subject", () => {
    expect(buildEml({ to: "", subject: "Zoë", body: "" })).toContain("Subject: =?UTF-8?B?");
  });
  it("leaves out the To: line when there is no valid address", () => {
    expect(buildEml({ to: "", subject: "x", body: "" })).not.toContain("To:");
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
