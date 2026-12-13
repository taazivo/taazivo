export function parseCatalogCsv(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (char === "," || char === "\n")) {
      row.push(cell);
      cell = "";
      if (char === "\n") { rows.push(row); row = []; }
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV has an unclosed quoted field.");
  if (row.length || cell) rows.push([...row, cell]);
  const headers = rows.shift()?.map((value) => value.trim()) ?? [];
  if (!headers.length || new Set(headers).size !== headers.length || headers.includes("")) throw new Error("The CSV needs unique column headings.");
  return rows.filter((values) => values.some(Boolean)).map((values, index) => {
    if (values.length !== headers.length) throw new Error(`Check the number of columns on row ${index + 2}.`);
    return Object.fromEntries(headers.map((key, column) => [key, values[column].trim()]));
  });
}

export function catalogCsvText(rows: (string | number | null | undefined)[][]) {
  return rows.map((row) => row.map((value) => {
    const text = String(value ?? "");
    return '"' + (/^[=+\-@\t\r\n]/.test(text) && !/^-\d+(\.\d+)?$/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

export function downloadCatalogCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", catalogCsvText(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parsePaise(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const parsed = Math.round(Number(value) * 100);
  return parsed <= 100000000 ? parsed : null;
}
