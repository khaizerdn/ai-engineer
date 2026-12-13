import { base64Url, buildMimeMessage, type EmailAttachment, type EmailDraft } from "@/core";

/**
 * Save drafts straight into the office manager's own Gmail, from her browser.
 *
 * Turned on by setting NEXT_PUBLIC_GOOGLE_CLIENT_ID at build time. Without it the page
 * hides the button and only offers the "Send in Gmail" button, which needs no setup.
 *
 * The access token lives in memory for this visit only. Nothing is stored and nothing
 * passes through our server: the browser talks to Google directly.
 */

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
const SCOPE = "https://www.googleapis.com/auth/gmail.compose";
const GIS_SRC = "https://accounts.google.com/gsi/client";

export const gmailEnabled = CLIENT_ID.length > 0;
export const GMAIL_DRAFTS_URL = "https://mail.google.com/mail/#drafts";

/** Opens one saved draft in Gmail's compose window. Falls back to the Drafts folder. */
export function gmailDraftUrl(messageId: string): string {
  return messageId ? `${GMAIL_DRAFTS_URL}?compose=${encodeURIComponent(messageId)}` : GMAIL_DRAFTS_URL;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void;
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type: string; message?: string }) => void;
  }): TokenClient;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

/** Something went wrong in a way the office manager can understand and act on. */
export class GmailError extends Error {}

let scriptLoading: Promise<GoogleOAuth2> | null = null;

function loadGoogleScript(): Promise<GoogleOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  scriptLoading ??= new Promise<GoogleOAuth2>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => {
      const oauth2 = window.google?.accounts?.oauth2;
      if (oauth2) resolve(oauth2);
      else reject(new GmailError("Google sign-in did not load. Check your internet connection and try again."));
    };
    script.onerror = () => {
      scriptLoading = null;
      script.remove();
      reject(new GmailError("Could not reach Google. Check your internet connection and try again."));
    };
    document.head.appendChild(script);
  });
  return scriptLoading;
}

let cached: { token: string; expiresAt: number } | null = null;

/** Ask Google for permission to create drafts. Shows Google's sign-in popup the first time. */
export async function requestGmailToken(): Promise<string> {
  if (!gmailEnabled) throw new GmailError("Gmail drafts are not set up on this page.");
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const oauth2 = await loadGoogleScript();
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (response) => {
        if (response.access_token) {
          cached = { token: response.access_token, expiresAt: Date.now() + (response.expires_in ?? 3600) * 1000 };
          resolve(response.access_token);
        } else {
          reject(
            new GmailError(
              response.error === "access_denied"
                ? "Google sign-in was cancelled, so no drafts were saved."
                : "Google did not allow access to Gmail drafts.",
            ),
          );
        }
      },
      error_callback: (error) => {
        reject(
          new GmailError(
            error.type === "popup_failed_to_open"
              ? "Your browser blocked the Google sign-in window. Allow pop-ups for this page and try again."
              : "Google sign-in was closed, so no drafts were saved.",
          ),
        );
      },
    });
    client.requestAccessToken();
  });
}

/** Forget the token, for example after Google rejects it. */
export function forgetGmailToken(): void {
  cached = null;
}

/** Save one draft, with any attached files, in the signed-in user's Gmail. */
export async function createGmailDraft(
  token: string,
  draft: EmailDraft,
  attachments: EmailAttachment[] = [],
  fetcher: typeof fetch = fetch,
): Promise<{ draftId: string; messageId: string }> {
  const raw = base64Url(buildMimeMessage(draft, attachments));
  let response: Response;
  try {
    response = await fetcher("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { raw } }),
    });
  } catch {
    throw new GmailError("Could not reach Gmail. Check your internet connection.");
  }
  if (response.status === 401) {
    forgetGmailToken();
    throw new GmailError("Your Google sign-in expired. Click the button again to sign in.");
  }
  if (!response.ok) throw new GmailError(`Gmail refused the draft (error ${response.status}).`);
  const data = (await response.json()) as { id?: string; message?: { id?: string } };
  return { draftId: data.id ?? "", messageId: data.message?.id ?? "" };
}
