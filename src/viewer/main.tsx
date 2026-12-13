/**
 * The script inside a downloaded page. It renders the app's own results screen (the same
 * ResultsView, table and candidate details) from the data saved in the page, so the file always
 * looks and works like the web page it came from.
 *
 * Built into public/export-viewer.js by scripts/build-viewer.mjs; see src/lib/export-page.ts.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ResultsView } from "@/components/ResultsView";
import type { ExportPageData } from "@/lib/export-page";

const data = JSON.parse(document.getElementById("export-data")!.textContent!) as ExportPageData;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ResultsView mode="export" result={data.result} initialManager={data.manager} initialType={data.type} />
  </StrictMode>,
);
