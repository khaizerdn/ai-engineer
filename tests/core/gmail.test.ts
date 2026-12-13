import { describe, expect, it, vi } from "vitest";
import { createGmailDraft, GmailError } from "@/lib/gmail";

const draft = { to: "dana@example.com", subject: "Stuck candidates for Dana Wu", body: "Hi Dana,\nThanks," };

function respond(status: number, json: unknown = {}) {
  return vi.fn(async () => new Response(JSON.stringify(json), { status }));
}

describe("saving a Gmail draft", () => {
  it("posts the message to the user's own drafts with the access token", async () => {
    const fetcher = respond(200, { id: "r-123" });
    const id = await createGmailDraft("tok", draft, fetcher as unknown as typeof fetch);
    expect(id).toBe("r-123");

    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/drafts");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");

    const raw = JSON.parse(init.body as string).message.raw as string;
    const message = Buffer.from(raw, "base64url").toString("utf8");
    expect(message).toContain("To: dana@example.com\r\n");
    expect(message).toContain("Subject: Stuck candidates for Dana Wu\r\n");
    expect(message).not.toContain("X-Unsent");
    expect(message.endsWith("\r\n\r\nHi Dana,\r\nThanks,\r\n")).toBe(true);
  });

  it("explains an expired sign-in", async () => {
    await expect(createGmailDraft("tok", draft, respond(401) as unknown as typeof fetch)).rejects.toThrow(/expired/);
  });

  it("explains other refusals with the error code", async () => {
    await expect(createGmailDraft("tok", draft, respond(403) as unknown as typeof fetch)).rejects.toThrow(/error 403/);
  });

  it("explains a network failure", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(createGmailDraft("tok", draft, fetcher as unknown as typeof fetch)).rejects.toBeInstanceOf(GmailError);
  });
});
