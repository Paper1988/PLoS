import type { ReviewItem } from "./schedule";

export type CardContent = Pick<ReviewItem, "prompt" | "answer">;
type Row = { line: number; fields: string[] };

// Preserve quoted line breaks and escaped double quotes, tracking physical lines for errors.
export function parseCsv(text: string) {
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows: Row[] = [];
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i <= input.length; i++) {
    const char = input[i] ?? "\n";
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        if (char === "\n") line++;
        field += char;
      }
    } else if (char === "," || char === "\n") {
      fields.push(field.trim());
      field = "";
      closed = false;
      if (char === "\n") {
        if (fields.length > 1 || fields[0]) rows.push({ line: start, fields });
        fields = [];
        start = ++line;
      }
    } else if (char === '"' && !field.trim() && !closed) {
      field = "";
      quoted = true;
    } else if (char === '"' || (closed && char.trim())) {
      throw new Error(`Invalid quotation mark on line ${line}.`);
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error(`Unclosed quotation mark on line ${start}.`);
  if (!rows.length) throw new Error("This file contains no cards.");
  const headers = rows[0].fields.map(value => value.toLowerCase());
  const front = headers.findIndex(value => ["question", "prompt", "front", "題目", "問題", "正面"].includes(value));
  const back = headers.findIndex(value => ["answer", "back", "答案", "背面"].includes(value));
  const header = front >= 0 && back >= 0;
  const records = header ? rows.slice(1) : rows;
  if (!records.length) throw new Error("Add at least one row below the headings.");
  return records.map(({ line, fields }) => ({
    line,
    prompt: fields[header ? front : 0] ?? "",
    answer: fields[header ? back : 1] ?? "",
    invalid: fields.length !== (header ? headers.length : 2),
  }));
}

export function previewCsv(rows: ReturnType<typeof parseCsv>, existing: readonly CardContent[]) {
  const key = (card: CardContent) => JSON.stringify([card.prompt.trim(), card.answer.trim()]);
  const seen = new Set(existing.map(key));
  const cards: CardContent[] = [];
  const skipped: { line: number; reason: string }[] = [];
  for (const row of rows) {
    const reason = row.invalid ? "Incorrect column count" : !row.prompt || !row.answer
      ? "Missing question or answer" : seen.has(key(row)) ? "Duplicate" : "";
    if (reason) skipped.push({ line: row.line, reason });
    else {
      seen.add(key(row));
      cards.push({ prompt: row.prompt, answer: row.answer });
    }
  }
  return { cards, skipped };
}
