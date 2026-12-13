/** "1 row has" / "3 rows have" */
export function describeRows(count: number): string {
  return count === 1 ? "1 row has" : `${count} rows have`;
}

/** "Lena Lee, Rosa Lopez and 3 more" */
export function listWithMore(items: string[], max = 5): string {
  if (items.length <= max) {
    if (items.length <= 1) return items.join("");
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  }
  return `${items.slice(0, max).join(", ")} and ${items.length - max} more`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}
