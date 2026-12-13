/**
 * Stand-ins used only in the downloaded page's bundle (see scripts/build-viewer.mjs). The page is
 * read-only, so ResultsView never shows its download and Gmail buttons there; swapping them out
 * keeps the file small (no file reader, rules checker or Gmail code inside).
 */
export const gmailEnabled = false;

export function EmailActions(): null {
  return null;
}

export function GmailAllDrafts(): null {
  return null;
}
