"use client";

import { invoke, isTauri } from "@tauri-apps/api/core";
import { FileUp, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { importReviews, type Subject } from "../../subjects/storage/subject-storage";
import { parseCsv, previewCsv } from "../csv";
import { modal, primary } from "./review-session";

export function CsvImport({ subjects, selected, onImport }: {
  subjects: readonly Subject[]; selected: string; onImport: (subject: string, count: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [subjectId, setSubjectId] = useState("");
  const [rows, setRows] = useState<ReturnType<typeof parseCsv>>([]);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const subject = subjects.find(item => item.id === subjectId);
  const { cards, skipped } = useMemo(() => previewCsv(rows, subject?.reviews ?? []), [rows, subject]);

  async function read(file?: File) {
    if (!file && !isTauri()) {
      setRows([]);
      setError("");
      return;
    }
    setReading(true);
    try {
      let text: string;
      if (file) {
        if (!/\.csv$/i.test(file.name)) throw new Error("Choose a .csv file.");
        if (file.size > 2 * 1024 * 1024) throw new Error("Split this file into CSV files under 2 MB.");
        text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
        setFileName(file.name);
      } else {
        const chosen = await invoke<[string, string] | null>("open_card_csv");
        if (!chosen) return;
        setFileName(chosen[0]);
        text = chosen[1];
      }
      setError("");
      setRows(parseCsv(text));
    } catch (cause) {
      setRows([]);
      setFileName("");
      setError(typeof cause === "string" ? cause : cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Save the CSV as UTF-8 and try again.");
    } finally {
      setReading(false);
    }
  }

  function confirm() {
    if (reading || !subject || !cards.length) return;
    const message = importReviews(subject.id, cards);
    if (message) return setError(message);
    onImport(subject.id, cards.length);
    dialog.current?.close();
  }

  return <>
    <button className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-primary/10"
      disabled={reading} onClick={() => {
        setSubjectId(selected || subjects[0]?.id || "");
        setRows([]);
        setFileName("");
        setError("");
        dialog.current?.showModal();
      }}>
      <FileUp size={16} />Import CSV
    </button>
    <dialog ref={dialog} aria-labelledby="csv-title" className={modal} onClose={event => event.currentTarget.querySelector("form")?.reset()}>
      <form className="space-y-5" onSubmit={event => { event.preventDefault(); confirm(); }}>
        <div className="flex items-center justify-between">
          <h3 id="csv-title" className="text-xl font-medium">Import cards</h3>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close import" className="rounded-lg p-2 hover:bg-primary/10"><X size={18} /></button>
        </div>
        <label className="block text-sm font-medium">Add to subject
          <select required value={subject?.id ?? ""} onChange={event => setSubjectId(event.target.value)}
            className="mt-2 block w-full rounded-xl border border-border bg-surface px-3 py-2.5">
            {!subject && <option value="">Select a subject</option>}
            {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className="space-y-2 text-sm">
          <p className="text-muted">UTF-8 CSV · Up to 2 MB. Use two columns, question then answer. The header is optional.</p>
          <pre className="overflow-x-auto rounded-lg bg-primary/5 p-3 text-xs">question,answer{"\n"}Capital of Japan?,Tokyo</pre>
          {isTauri() ? <div className="flex items-center gap-3">
            <button type="button" disabled={reading} className="shrink-0 rounded-lg border border-border px-3 py-2"
              onClick={() => void read()}>Choose CSV</button>
            <span className="truncate">{fileName}</span>
          </div> : <input type="file" aria-label="Choose CSV" accept=".csv,text/csv" disabled={reading}
            className="w-full truncate file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-border file:px-3 file:py-2"
            onChange={event => void read(event.target.files?.[0])} />}
        </div>
        {reading && <p role="status">Reading file…</p>}
        {!!rows.length && <div className="motion-enter space-y-3 text-sm">
          <p aria-live="polite" className="font-medium">{cards.length} new · {skipped.length} skipped</p>
          {cards.length > 0 && <div className="max-h-48 overflow-auto rounded-xl border border-border">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="sticky top-0 bg-surface text-muted"><tr><th className="p-2">Question</th><th className="p-2">Answer</th></tr></thead>
              <tbody>{cards.slice(0, 20).map(({ prompt, answer }, index) =>
                <tr key={index} className="border-t border-border align-top">
                  {[prompt, answer].map((value, side) => <td key={side} className="p-2 whitespace-pre-wrap wrap-anywhere">{value}</td>)}
                </tr>)}</tbody>
            </table>
          </div>}
          {cards.length > 20 && <p className="text-xs text-muted">Previewing the first 20 new cards.</p>}
          {!!skipped.length && <details>
            <summary className="cursor-pointer font-medium">Skipped rows</summary>
            <ul className="mt-2 max-h-28 overflow-auto text-muted">{skipped.slice(0, 100).map(row =>
              <li key={row.line}>Line {row.line} · {row.reason}</li>)}
              {skipped.length > 100 && <li>And {skipped.length - 100} more</li>}
            </ul>
          </details>}
        </div>}
        {error && <p role="alert" className="form-error text-sm">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className="px-3 text-sm">Cancel</button>
          <button type="submit" className={primary} disabled={reading || !subject || !cards.length}>
            Import {cards.length || ""} {cards.length === 1 ? "card" : "cards"}
          </button>
        </div>
      </form>
    </dialog>
  </>;
}
