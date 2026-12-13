import { describe, expect, it, vi } from "vitest";
import { createGmailDraft, gmailDraftUrl, GmailError } from "@/lib/gmail";
import { HTML_MIME } from "@/lib/export-page";

const draft = { body: "Hi Dana,\nThanks," };

function respond(status: number, json: unknown = {}) {
  return vi.fn(async () => new Response(JSON.stringify(json), { status }));
}

function sentMessage(fetcher: ReturnType<typeof respond>): string {
  const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  const raw = JSON.parse(init.body as string).message.raw as string;
  return Buffer.from(raw, "base64url").toString("utf8");
}

describe("saving a Gmail draft", () => {
  it("posts the message to the user's own drafts with the access token", async () => {
    const fetcher = respond(200, { id: "r-123", message: { id: "m-456" } });
    const ids = await createGmailDraft("tok", draft, [], fetcher as unknown as typeof fetch);
    expect(ids).toEqual({ draftId: "r-123", messageId: "m-456" });

    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/drafts");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");

    const message = sentMessage(fetcher);
    expect(message).not.toMatch(/^(To|Subject):/m);
    expect(message.endsWith("\r\n\r\nHi Dana,\r\nThanks,\r\n")).toBe(true);
  });

  it("attaches the page so it arrives byte for byte", async () => {
    const data = new Uint8Array(5000).map((_, i) => (i * 7) % 256);
    const fetcher = respond(200, { id: "r", message: { id: "m" } });
    await createGmailDraft("tok", draft, [{ fileName: "Stuck candidates - Dana Wu - 2026-11-30.html", mimeType: HTML_MIME, data }], fetcher as unknown as typeof fetch);

    const message = sentMessage(fetcher);
    const boundary = message.match(/boundary="([^"]+)"/)![1]!;
    const parts = message.split(`--${boundary}`);
    expect(parts).toHaveLength(4); // preamble, text, file, closing
    expect(parts[1]).toContain("Hi Dana,\r\nThanks,");
    expect(parts[2]).toContain(`Content-Type: ${HTML_MIME}; name="Stuck candidates - Dana Wu - 2026-11-30.html"`);
    expect(parts[2]).toContain('Content-Disposition: attachment; filename="Stuck candidates - Dana Wu - 2026-11-30.html"');
    const encoded = parts[2]!.split("\r\n\r\n")[1]!;
    expect(encoded.split("\r\n").every((l) => l.length <= 76)).toBe(true);
    expect(Buffer.from(encoded.replace(/\r\n/g, ""), "base64").equals(Buffer.from(data))).toBe(true);
    expect(parts[3]!.startsWith("--")).toBe(true);
  });

  it("opens the saved draft in Gmail, or the Drafts folder without an id", () => {
    expect(gmailDraftUrl("m-456")).toBe("https://mail.google.com/mail/#drafts?compose=m-456");
    expect(gmailDraftUrl("")).toBe("https://mail.google.com/mail/#drafts");
  });

  it("explains an expired sign-in", async () => {
    await expect(createGmailDraft("tok", draft, [], respond(401) as unknown as typeof fetch)).rejects.toThrow(/expired/);
  });

  it("explains other refusals with the error code", async () => {
    await expect(createGmailDraft("tok", draft, [], respond(403) as unknown as typeof fetch)).rejects.toThrow(/error 403/);
  });

  it("explains a network failure", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(createGmailDraft("tok", draft, [], fetcher as unknown as typeof fetch)).rejects.toBeInstanceOf(GmailError);
  });
});
