type Cell = string | number | boolean | null | undefined | readonly string[];

/**
 * Builds RFC 4180 CSV. Cells that start with = + - @ (or tab/CR) are prefixed
 * with a quote so spreadsheet apps do not run them as formulas.
 */
export function toCsv(columns: readonly string[], rows: readonly Record<string, Cell>[]): string {
  const escape = (value: Cell) => {
    if (value === null || value === undefined) return "";
    let s = Array.isArray(value) ? value.join("; ") : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(","), ...rows.map((r) => columns.map((c) => escape(r[c])).join(","))];
  return `${lines.join("\r\n")}\r\n`;
}
