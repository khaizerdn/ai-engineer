/**
 * Generate a large, deliberately messy export for load testing.
 *
 *   npx tsx scripts/make-large-file.ts [rows] [output]
 *   npx tsx scripts/make-large-file.ts 12000 samples/large_12000.csv
 *
 * The data is made up and repeatable (fixed random seed).
 */
import { writeFileSync } from "node:fs";

export function makeLargeCsv(rowCount: number, seed = 42): string {
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

  const first = ["Ana", "Ben", "Carla", "Dev", "Eli", "Fay", "Hana", "Ivan", "Jade", "Kai", "Lena", "Marco", "Nia", "Omar", "Pia", "Quinn", "Rosa", "Sam", "Tara", "Zoe"];
  const last = ["Brown", "Garcia", "Kim", "Lee", "Lopez", "Nguyen", "Patel", "Reyes", "Santos", "Smith"];
  const jobs: [string, string][] = [
    ["Office Assistant", "Dana Wu"],
    ["Customer Service Rep", "Dana Wu"],
    ["HVAC Technician", "Mike Torres"],
    ["Plumber", "Mike Torres"],
    ["Electrician", ""],
    ["Roofer", "Priya Shah"],
    ["Dispatcher", "Priya Shah"],
  ];
  const statuses = ["New candidate", "Send Assessment", "Assessment Completed", "Interview Requested", "Interview Scheduled", "Offer Sent", "Rejected"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const formatDate = (d: Date) => {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const r = rand();
    if (r < 0.05) return ""; // missing
    if (r < 0.4) return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (r < 0.7) return `${day} ${months[m - 1]} ${y}`;
    return `${m}/${day}/${y}`;
  };

  const lines = ["Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score,Source"];
  const base = Date.UTC(2026, 10, 30);
  let previous = "";
  for (let i = 0; i < rowCount; i++) {
    if (previous && rand() < 0.02) {
      lines.push(previous); // exact duplicate
      continue;
    }
    const f = pick(first);
    const l = pick(last);
    const n = Math.floor(rand() * 400);
    const [job, manager] = pick(jobs);
    const date = new Date(base - Math.floor(rand() * 40) * 86_400_000);
    const score = rand() < 0.3 ? "" : String(50 + Math.floor(rand() * 50));
    const name = rand() < 0.01 ? `"${l}, ${f}"` : `${f} ${l}`;
    const line = [name, `${f}.${l}${n}@example.com`.toLowerCase(), job, manager, pick(statuses), formatDate(date), score, pick(["Indeed", "Website", "Referral"])].join(",");
    lines.push(line);
    previous = line;
  }
  return lines.join("\n") + "\n";
}

if (process.argv[1]?.endsWith("make-large-file.ts")) {
  const rows = Number(process.argv[2] ?? 12000);
  const out = process.argv[3] ?? `samples/large_${rows}.csv`;
  writeFileSync(out, makeLargeCsv(rows));
  console.log(`Wrote ${rows} rows to ${out}`);
}
