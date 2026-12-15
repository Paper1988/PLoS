"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { exportBackup, previewBackup, restoreBackup } from "./backup";

const button = "inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-background disabled:opacity-50";

export function BackupPanel() {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    name: string; text: string; data: ReturnType<typeof previewBackup>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const summary = preview?.data.summary;

  function download() {
    setError("");
    try {
      const text = exportBackup(window.localStorage);
      const url = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "PLoS-" + new Date().toISOString().slice(0, 19).replaceAll(":", "-") + ".plos";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("No readable data to export. Check your saved data and try again.");
    }
  }

  async function inspect(file: File) {
    setPreview(null);
    setError("");
    setLoading(true);
    try {
      if (!file.name.toLowerCase().endsWith(".plos")) throw new Error();
      const text = await file.text();
      setPreview({ name: file.name, text, data: previewBackup(text) });
    } catch {
      setError("Choose a valid .plos backup created by a supported version of PLōS.");
    } finally {
      setLoading(false);
    }
  }

  function restore() {
    if (!preview) return;
    try {
      restoreBackup(window.localStorage, preview.text);
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not access local storage.");
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-6">
      <h3 className="text-xl font-medium">Local backup</h3>
      <p className="text-sm text-muted">
        Save your study data and preferences to an unencrypted .plos file. Files stay on your device.
        A running timer is saved as paused.
      </p>
      <div className="flex flex-wrap gap-3">
        <button className={button} onClick={download}><Download size={16} />Export backup</button>
        <button className={button} disabled={loading} onClick={() => input.current?.click()}>
          <Upload size={16} />{loading ? "Reading file…" : "Import backup"}
        </button>
        <input ref={input} type="file" hidden accept=".plos" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void inspect(file);
        }} />
      </div>
      {preview && summary && (
        <div aria-live="polite" className="space-y-4 border-t border-border pt-5 text-sm">
          <div>
            <h4 className="font-medium">Backup preview</h4>
            <p className="mt-1 break-all text-muted">{preview.name} · {preview.data.createdAt.toLocaleString()}</p>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Object.entries({
              Subjects: summary.names.length, "Daily goals": summary.goals, "Review cards": summary.reviews,
              "Planned sessions": summary.plans, "Focus sessions": summary.sessions, "Completed loops": summary.loops,
            }).map(([label, count]) => (
              <div key={label}><dt className="text-muted">{label}</dt><dd className="text-lg font-medium">{count}</dd></div>
            ))}
          </dl>
          {summary.names.length > 0 && <p className="max-h-24 overflow-auto wrap-anywhere">{summary.names.join(" · ")}</p>}
          <p className="text-muted">
            {summary.preferences.focusMinutes} min focus · {summary.preferences.breakMinutes} min break · {summary.preferences.repetitions} per loop
            {" · "}Timer {summary.timerStatus} · Theme {summary.theme}
          </p>
          <p>Restoring will replace all PLōS data on this device, including the current timer and settings.
            Close other PLōS tabs first. Export a copy above to keep your current data.</p>
          <div className="flex flex-wrap gap-3">
            <button className={button} onClick={() => { setPreview(null); setError(""); }}>Cancel</button>
            <button className="rounded-xl bg-foreground px-4 py-2.5 font-medium text-background" onClick={restore}>
              Replace data and restore
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
    </section>
  );
}
