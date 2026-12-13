import { describe, expect, it } from "vitest";
import { base64Url, buildEmailDraft, buildEml, buildGmailComposeUrl, buildMimeMessage, DEFAULT_RULES, GMAIL_URL_LIMIT, parseRules } from "@/core";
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

describe("Gmail compose links", () => {
  it("fill in To, Subject and the whole body", () => {
    const draft = { to: "zoë@example.com", subject: "Stuck for Zoë & co #1", body: "Hi Zoë,\n\n1. A & B #2\nThanks," };
    const { url, bodyIncluded } = buildGmailComposeUrl(draft);
    expect(bodyIncluded).toBe(true);
    expect(url.startsWith("https://mail.google.com/mail/?view=cm&fs=1")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("to")).toBe("zoë@example.com");
    expect(params.get("su")).toBe(draft.subject);
    expect(params.get("body")).toBe(draft.body);
  });
  it("leave out an address that is not valid", () => {
    const { url } = buildGmailComposeUrl({ to: "not an address", subject: "x", body: "y" });
    expect(new URL(url).searchParams.has("to")).toBe(false);
  });
  it("cannot be broken by line breaks hidden in the subject", () => {
    const { url } = buildGmailComposeUrl({ to: "", subject: "Hi\r\nBcc: evil@example.com", body: "" });
    expect(new URL(url).searchParams.get("su")).toBe("Hi Bcc: evil@example.com");
  });
  it("drop the body, but keep To and Subject, when the email is too long for a link", () => {
    const { url, bodyIncluded } = buildGmailComposeUrl({ to: "dana@example.com", subject: "Long", body: "x".repeat(GMAIL_URL_LIMIT) });
    expect(bodyIncluded).toBe(false);
    expect(url.length).toBeLessThanOrEqual(GMAIL_URL_LIMIT);
    const params = new URL(url).searchParams;
    expect(params.get("to")).toBe("dana@example.com");
    expect(params.has("body")).toBe(false);
  });
  it("fit the sample's longest email (Dana Wu) in full", () => {
    const rules = { ...DEFAULT_RULES, managerEmails: { "Dana Wu": "dana@example.com" } };
    const r = ok(runFile("samples/sample_export.csv", SAMPLE_AS_OF, rules));
    const dana = r.managers.find((m) => m.name === "Dana Wu")!;
    expect(buildGmailComposeUrl(buildEmailDraft(dana, SAMPLE_AS_OF, { senderName: "Pat" })).bodyIncluded).toBe(true);
  });
});

describe("Gmail API messages", () => {
  it("are the .eml without the desktop-only unsent marker", () => {
    const draft = { to: "dana@example.com", subject: "Zoë", body: "a\nb" };
    const gmail = buildMimeMessage(draft, { unsent: false });
    expect(gmail).not.toContain("X-Unsent");
    expect(buildEml(draft)).toBe(gmail.replace("MIME-Version", "X-Unsent: 1\r\nMIME-Version"));
  });
  it("encode as URL-safe base64 that decodes back to the same UTF-8 text", () => {
    const text = "Zoë ✓ ??>>~~ end";
    const encoded = base64Url(text);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(encoded, "base64url").toString("utf8")).toBe(text);
  });
});
