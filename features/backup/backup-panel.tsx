"use client";

import { invoke, isTauri } from "@tauri-apps/api/core";
import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { workspaceStorage } from "../../lib/storage";
import { exportBackup, previewBackup, restoreWorkspace } from "./backup";

const button = "inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-background disabled:opacity-50";

export function BackupPanel() {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    name: string; text: string; data: ReturnType<typeof previewBackup>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const summary = preview?.data.summary;

  const [saved, setSaved] = useState(false);

  async function download() {
    setSaved(false);
    setError("");
    try {
      const text = exportBackup(workspaceStorage());
      if (isTauri()) {
        setLoading(true);
        setSaved(await invoke<boolean>("save_backup", { text }));
        return;
      }
      const url = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "PLoS-" + new Date().toISOString().slice(0, 19).replaceAll(":", "-") + ".plos";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not export backup. Check your saved data and choose a writable .plos file.");
    } finally {
      setLoading(false);
    }
  }

  async function chooseFile() {
    if (isTauri()) {
      await inspect();
    } else {
      input.current?.click();
    }
  }

  async function inspect(file?: File) {
    setSaved(false);
    setPreview(null);
    setError("");
    setLoading(true);
    try {
      const selected = file
        ? [file.name, await file.text()]
        : await invoke<[string, string] | null>("open_backup");
      if (!selected) return;
      const [name, text] = selected;
      if (!name.toLowerCase().endsWith(".plos")) throw new Error();
      setPreview({ name, text, data: previewBackup(text) });
    } catch {
      setError("Choose a valid .plos backup created by a supported version of PLōS.");
    } finally {
      setLoading(false);
    }
  }

  async function restore() {
    if (!preview || loading) return;
    setLoading(true);
    try {
      await restoreWorkspace(preview.text);
      window.location.reload();
    } catch (cause) {
      setLoading(false);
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
        <button className={button} disabled={loading} onClick={download}><Download size={16} />Export backup</button>
        <button className={button} disabled={loading} onClick={chooseFile}>
          <Upload size={16} />Import backup
        </button>
        <input ref={input} type="file" hidden accept=".plos" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void inspect(file);
        }} />
      </div>
      {preview && summary && (
        <div aria-live="polite" className="motion-enter space-y-4 border-t border-border pt-5 text-sm">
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
            <button className={button} disabled={loading} onClick={() => { setPreview(null); setError(""); }}>Cancel</button>
            <button className="rounded-xl bg-foreground px-4 py-2.5 font-medium text-background" disabled={loading} onClick={restore}>
              Replace data and restore
            </button>
          </div>
        </div>
      )}
      {saved && <p role="status" className="text-sm text-muted">Backup saved.</p>}
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
    </section>
  );
}
