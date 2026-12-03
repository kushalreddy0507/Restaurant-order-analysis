export type CsvPreview = {
  headers: string[];
  rows: string[][];
  rowCount: number;
};

function parseRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];

    if (character === '"') {
      if (quoted && next === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (!quoted && character === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (!quoted && (character === "\n" || character === "\r")) {
      row.push(field);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      field = "";
      if (character === "\r" && next === "\n") index += 1;
      continue;
    }

    field += character;
  }

  if (quoted) throw new Error("This CSV has an unclosed quoted field.");
  row.push(field);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function uniqueHeaders(values: string[]): string[] {
  const seen = new Map<string, number>();
  return values.map((value, index) => {
    const clean = (index === 0 ? value.replace(/^\uFEFF/, "") : value).trim() || `Column ${index + 1}`;
    const count = (seen.get(clean.toLowerCase()) ?? 0) + 1;
    seen.set(clean.toLowerCase(), count);
    return count === 1 ? clean : `${clean} (${count})`;
  });
}

export function createCsvPreview(text: string, previewRows = 8): CsvPreview {
  const parsed = parseRows(text);
  if (parsed.length < 2) throw new Error("The CSV needs a header row and at least one data row.");

  const headers = uniqueHeaders(parsed[0]);
  const rows = parsed.slice(1);
  return {
    headers,
    rows: rows.slice(0, previewRows).map((values) => headers.map((_, index) => (values[index] ?? "").trim())),
    rowCount: rows.length,
  };
}
