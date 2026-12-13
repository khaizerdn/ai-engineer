import type { AnalysisResult, ManagerReport } from "@/core/types";
import type { TypeFilter } from "@/components/ResultsView";

/**
 * The downloadable page: one .html file that is the app's own results screen, frozen with the
 * data in view. It is built from the live app, so it can never drift from the web page:
 *
 * - the script is the app's ResultsView (and its table and candidate details), bundled into
 *   public/export-viewer.js by scripts/build-viewer.mjs from the same source files;
 * - the styles are copied from the page's own stylesheets at the moment of download.
 *
 * Everything is inside the file: no internet connection, login or app needed to open it.
 */

export const HTML_MIME = "text/html";

/** What the page's script receives. */
export interface ExportPageData {
  result: AnalysisResult;
  /** managerValue of the manager to start on, or "" for all managers. */
  manager: string;
  type: TypeFilter;
}

/** Where the bundled viewer is served from (see scripts/build-viewer.mjs). */
export const VIEWER_URL = "/export-viewer.js";

/** Text that is safe inside a <script> element. */
function scriptSafe(text: string): string {
  return text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Every style rule the page is using right now, as one stylesheet. */
export function pageStyles(doc: Document = document): string {
  const out: string[] = [];
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) out.push(rule.cssText);
    } catch {
      // A stylesheet from another site can't be read. The app has none, so nothing is lost.
    }
  }
  return out.join("\n");
}

let viewerScript: Promise<string> | null = null;

/** The bundled viewer. Fetched once per visit; in development it is fetched fresh each time. */
async function loadViewer(): Promise<string> {
  const fresh = process.env.NODE_ENV !== "production";
  if (!viewerScript || fresh) {
    viewerScript = fetch(VIEWER_URL, { cache: fresh ? "no-store" : "default" }).then(async (response) => {
      if (!response.ok) throw new Error(`The page viewer is missing (${response.status}). Run "npm run build" or "npm run dev".`);
      return response.text();
    });
    viewerScript.catch(() => (viewerScript = null));
  }
  return viewerScript;
}

/**
 * The downloadable page for the managers in view.
 * Only those managers' candidates go in the file: a page for Dana Wu holds nobody else's.
 */
export async function buildExportPage(opts: {
  title: string;
  result: AnalysisResult;
  managers: ManagerReport[];
  manager: string;
  type: TypeFilter;
}): Promise<string> {
  const data: ExportPageData = {
    // Issues can name candidates of other managers, and the page does not show them.
    result: { ...opts.result, managers: opts.managers, issues: [] },
    manager: opts.manager,
    type: opts.type,
  };
  const [script, styles] = [await loadViewer(), pageStyles()];
  const htmlClass = escapeHtml(document.documentElement.className);
  const bodyClass = escapeHtml(document.body.className);

  return `<!DOCTYPE html>
<html lang="en" class="${htmlClass}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<style>${styles.replace(/<\/(style)/gi, "<\\/$1")}</style>
</head>
<body class="${bodyClass}">
<div id="root" style="display:contents"></div>
<noscript>This page needs JavaScript to show the candidate table.</noscript>
<script type="application/json" id="export-data">${scriptSafe(JSON.stringify(data).replace(/</g, "\\u003c"))}</script>
<script>${scriptSafe(script)}</script>
</body>
</html>
`;
}
