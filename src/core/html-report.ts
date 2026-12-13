import { formatDay } from "./dates";
import { daysText } from "./email";
import { alsoAppliedText, nextActionText, notesText, scoreText, statusDateText, TYPE_LABELS, whyText } from "./table";
import type { ClassifiedApplication, DayNumber, ManagerReport, Verdict } from "./types";

export const HTML_MIME = "text/html";

/** Which rows the page starts on: every type, or one. */
export type ReportFilter = "all" | Verdict["kind"];

const RANK: Record<Verdict["kind"], number> = { stuck: 0, needsDate: 1, waiting: 2, closed: 3 };

function daysOf(a: ClassifiedApplication): number {
  return a.verdict.kind === "stuck" || a.verdict.kind === "waiting" ? a.verdict.days : -1;
}

/** One table row, with every cell already worked out, as the page's script receives it. */
function rowData(a: ClassifiedApplication, managerIndex: number) {
  const v = a.verdict;
  // How overdue a stuck candidate is picks the colour of the days badge, as on the page.
  const over = v.kind === "stuck" ? v.days - v.thresholdDays : 0;
  return {
    m: managerIndex,
    k: v.kind,
    row: a.row,
    name: a.name,
    email: a.email,
    job: a.job,
    manager: a.manager,
    status: a.status,
    date: statusDateText(a),
    badDate: a.statusDate === null && a.rawStatusDate.trim() !== "",
    days: daysText(a),
    heat: v.kind !== "stuck" ? v.kind : over >= 10 ? "h4" : over >= 5 ? "h3" : over >= 2 ? "h2" : "h1",
    next: nextActionText(a),
    why: whyText(a),
    score: scoreText(a),
    also: alsoAppliedText(a),
    notes: notesText(a),
  };
}

/** JSON that is safe inside a <script> element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * A single HTML file that works like the app's results screen: the type filter with counts, the
 * same one-line-per-candidate table, and (with more than one manager) the hiring manager dropdown.
 * Everything is inside the file: no internet connection or login needed to open it.
 */
export function buildHtmlReport(opts: {
  title: string;
  asOf: DayNumber;
  managers: ManagerReport[];
  initialFilter?: ReportFilter;
}): string {
  const managers = opts.managers.map((m) => ({ name: m.name, unassigned: m.isUnassigned }));
  const rows = opts.managers
    .flatMap((m, i) => [...m.stuck, ...m.needsDate, ...m.waiting, ...m.closed].map((a) => ({ a, i })))
    .sort((x, y) => RANK[x.a.verdict.kind] - RANK[y.a.verdict.kind] || daysOf(y.a) - daysOf(x.a))
    .map(({ a, i }) => rowData(a, i));
  const data = {
    managers,
    rows,
    labels: TYPE_LABELS,
    filter: opts.initialFilter ?? "all",
  };
  const subtitle = `Counted up to ${formatDay(opts.asOf)}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<style>${CSS}</style>
</head>
<body>
<header class="top">
  <div class="title"><strong>${escapeHtml(opts.title)}</strong><span>${escapeHtml(subtitle)}</span></div>
</header>
<div class="bar">
  <select id="manager" aria-label="Hiring manager"${managers.length > 1 ? "" : " hidden"}></select>
  <div id="types" class="types" role="group" aria-label="Show"></div>
</div>
<main class="wrap">
  <table>
    <colgroup>${COLUMNS.map((c) => `<col style="width:${c.width}px">`).join("")}</colgroup>
    <thead><tr>${COLUMNS.map((c) => `<th class="${c.key}">${c.label}</th>`).join("")}</tr></thead>
    <tbody id="rows"></tbody>
  </table>
  <div id="more" class="more" hidden><button type="button" id="show-all"></button></div>
</main>
<script type="application/json" id="data">${scriptJson(data)}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

const COLUMNS = [
  { key: "row", label: "Row", width: 64 },
  { key: "cand", label: "Candidate", width: 170 },
  { key: "email", label: "Email", width: 220 },
  { key: "job", label: "Job title", width: 150 },
  { key: "mgr", label: "Hiring manager", width: 140 },
  { key: "type", label: "Type", width: 130 },
  { key: "status", label: "Status", width: 190 },
  { key: "date", label: "Status date", width: 140 },
  { key: "days", label: "Days waiting", width: 108 },
  { key: "next", label: "Next action", width: 320 },
  { key: "why", label: "Why", width: 290 },
  { key: "score", label: "Assessment score", width: 140 },
  { key: "also", label: "Also applied", width: 240 },
  { key: "notes", label: "Notes", width: 220 },
];

const CSS = `
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%;margin:0}
body{display:flex;flex-direction:column;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#18181b;background:#fff}
.top{padding:12px 24px;border-bottom:1px solid #e4e4e7}
.title{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
.title strong{font-size:16px}
.title span{color:#71717a;font-size:13px}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 24px;border-bottom:1px solid #e4e4e7}
select{height:36px;min-width:220px;padding:0 10px;border:1px solid #e4e4e7;border-radius:8px;background:#fff;font:inherit}
.types{display:flex;gap:4px;padding:4px;border-radius:12px;background:#f4f4f5;overflow-x:auto;scrollbar-width:none;max-width:100%}
.types::-webkit-scrollbar{display:none}
.types button{flex:none;display:flex;gap:6px;align-items:center;height:28px;padding:0 12px;border:0;border-radius:8px;background:none;color:#52525b;font:inherit;white-space:nowrap;cursor:pointer}
.types button:hover{color:#18181b}
.types button[aria-pressed=true]{background:#fff;color:#18181b;font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.types button span{color:#a1a1aa;font-weight:400;font-variant-numeric:tabular-nums}
.wrap{flex:1;min-height:0;overflow:auto}
table{table-layout:fixed;border-collapse:separate;border-spacing:0;width:${COLUMNS.reduce((n, c) => n + c.width, 0)}px;min-width:100%}
th,td{height:40px;padding:0 12px;border-right:1px solid #f4f4f5;border-bottom:1px solid #f4f4f5;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
th{position:sticky;top:0;z-index:2;height:36px;background:#fafafa;border-color:#e4e4e7;color:#71717a;font-size:12px;font-weight:500}
th.row,td.row{position:sticky;left:0;z-index:1;background:#fff;text-align:right;color:#a1a1aa;font-size:12px;font-variant-numeric:tabular-nums}
th.cand,td.cand{position:sticky;left:64px;z-index:1;background:#fff;border-right-color:#e4e4e7;font-weight:500}
th.row,th.cand{z-index:3;background:#fafafa}
tr:hover td,tr:hover td.row,tr:hover td.cand{background:#fafafa}
.tag{display:inline-block;padding:1px 8px;border-radius:6px;font-size:12px;font-weight:500;box-shadow:inset 0 0 0 1px currentColor}
.t-stuck{color:#b91c1c;background:#fef2f2}.t-needsDate{color:#b45309;background:#fffbeb}.t-waiting{color:#047857;background:#ecfdf5}.t-closed{color:#52525b;background:#f4f4f5}
.badge{display:inline-block;padding:1px 8px;border-radius:6px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}
.d-h4{background:#fee2e2;color:#991b1b}.d-h3{background:#ffedd5;color:#9a3412}.d-h2{background:#fef3c7;color:#92400e}.d-h1{background:#fef9c3;color:#854d0e}
.d-waiting{background:#f4f4f5;color:#52525b}.d-needsDate{background:#fef3c7;color:#92400e}.d-closed{color:#a1a1aa}
.muted{color:#d4d4d8}.bad{color:#b45309;font-style:italic}.unassigned{color:#a1a1aa;font-style:italic}
.empty{padding:32px 24px;color:#71717a}
.more{display:flex;justify-content:center;padding:12px;border-top:1px solid #f4f4f5}
.more button{height:36px;padding:0 14px;border:1px solid #e4e4e7;border-radius:8px;background:#fff;font:inherit;cursor:pointer}
@media (max-width:640px){.top,.bar{padding-left:16px;padding-right:16px}select{flex:1;min-width:0}.types{width:100%}}
@media print{.bar,.more{display:none}.wrap{overflow:visible}th{position:static}}
`;

/** The page's own script: plain JavaScript, no libraries. Builds the dropdown, filters and table from the data. */
const SCRIPT = `
(function () {
  var data = JSON.parse(document.getElementById("data").textContent);
  var PAGE = 200;
  var state = { manager: -1, filter: data.filter, showAll: false };
  var select = document.getElementById("manager");
  var types = document.getElementById("types");
  var body = document.getElementById("rows");
  var more = document.getElementById("more");
  var showAll = document.getElementById("show-all");
  var kinds = ["all", "stuck", "needsDate", "waiting", "closed"];

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function num(n) { return n.toLocaleString("en-US"); }
  function cell(cls, text, inner) {
    return '<td class="' + cls + '" title="' + esc(text) + '">' + (inner !== undefined ? inner : text ? esc(text) : '<span class="muted">—</span>') + "</td>";
  }
  function inScope(r) { return state.manager < 0 || r.m === state.manager; }

  if (data.managers.length > 1) {
    var opts = ['<option value="-1">All managers</option>'];
    data.managers.forEach(function (m, i) { opts.push('<option value="' + i + '">' + esc(m.name) + "</option>"); });
    select.innerHTML = opts.join("");
    select.addEventListener("change", function () { state.manager = Number(select.value); state.showAll = false; render(); });
  }
  showAll.addEventListener("click", function () { state.showAll = true; render(); });

  function render() {
    var scoped = data.rows.filter(inScope);
    var counts = { all: scoped.length, stuck: 0, needsDate: 0, waiting: 0, closed: 0 };
    scoped.forEach(function (r) { counts[r.k]++; });
    types.innerHTML = kinds.map(function (k) {
      return '<button type="button" data-k="' + k + '" aria-pressed="' + (k === state.filter) + '">' +
        (k === "all" ? "All" : esc(data.labels[k])) + " <span>" + num(counts[k]) + "</span></button>";
    }).join("");
    var list = state.filter === "all" ? scoped : scoped.filter(function (r) { return r.k === state.filter; });
    var shown = state.showAll ? list : list.slice(0, PAGE);
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="14" class="empty">No candidates here.</td></tr>';
    } else {
      body.innerHTML = shown.map(function (r) {
        return "<tr>" +
          '<td class="row">' + r.row + "</td>" +
          cell("cand", r.name) +
          cell("email", r.email) +
          cell("job", r.job) +
          cell("mgr", r.manager || "Unassigned", r.manager ? esc(r.manager) : '<span class="unassigned">Unassigned</span>') +
          cell("type", data.labels[r.k], '<span class="tag t-' + r.k + '">' + esc(data.labels[r.k]) + "</span>") +
          cell("status", r.status) +
          cell("date", r.date, r.date ? (r.badDate ? '<span class="bad">' + esc(r.date) + "</span>" : esc(r.date)) : undefined) +
          cell("days", r.days, '<span class="badge d-' + r.heat + '">' + esc(r.days) + "</span>") +
          cell("next", r.next) +
          cell("why", r.why) +
          cell("score", r.score) +
          cell("also", r.also) +
          cell("notes", r.notes) +
          "</tr>";
      }).join("");
    }
    more.hidden = shown.length >= list.length;
    showAll.textContent = "Show all " + num(list.length);
  }

  types.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    state.filter = b.getAttribute("data-k");
    state.showAll = false;
    render();
  });
  render();
})();
`;
