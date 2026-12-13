/** "1 candidate", "3 candidates". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

/** "row 5", "rows 2, 5 and 9", "rows 2, 5, 9 and 37 more". */
export function rowList(rows: number[], show = 3): string {
  if (rows.length === 0) return "";
  if (rows.length === 1) return `row ${rows[0]}`;
  if (rows.length <= show + 1) {
    return `rows ${rows.slice(0, -1).join(", ")} and ${rows[rows.length - 1]}`;
  }
  return `rows ${rows.slice(0, show).join(", ")} and ${rows.length - show} more`;
}

/** "12,000" */
export function num(n: number): string {
  return n.toLocaleString("en-US");
}
