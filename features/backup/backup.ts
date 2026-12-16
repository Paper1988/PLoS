import { desktopStorage, workspaceStorage, type Changes, type WorkspaceStorage as LocalData } from "../../lib/storage";
import { MAX_WIDTH, MIN_EXPANDED } from "../../components/layout/sidebar-width";
import { appearanceKey } from "../../config/appearance";
import { pause } from "../focus/engine";
import { isLoopState } from "../focus/storage/loop-storage";
import { isFocusSession } from "../focus/storage/session-history";
import { defaults, validSettings } from "../focus/storage/timer-settings";
import { validDetails } from "../planner/storage/plan-storage";
import { parseSubjects } from "../subjects/storage/subject-storage";

const subjects = "plos:subjects:v1";
const timer = "plos:study-loop";
const settings = "plos:timer-settings:v1";
const sidebar = "plos:sidebar-width:v1";
const plan = "plos:planned-session:v1:";
const focus = "plos:focus-session:v1:";
const loop = "plos:completed-loop:v1:";
const keys = new Set([subjects, timer, settings, sidebar, appearanceKey]);
function isBackupKey(key: string) {
  return keys.has(key) || [plan, focus, loop].some(prefix => key.startsWith(prefix));
}

function read(storage: LocalData) {
  const data = new Map<string, string>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !isBackupKey(key)) continue;
    const value = storage.getItem(key);
    if (value !== null) data.set(key, value);
  }
  return data;
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("Invalid PLōS backup");
}

export function previewBackup(text: string) {
  const file = JSON.parse(text);
  check(file?.format === "PLoS" && file.version === 1 && typeof file.createdAt === "string" &&
    new Date(file.createdAt).toISOString() === file.createdAt && Array.isArray(file.entries) && file.entries.length);
  return { createdAt: new Date(file.createdAt), ...validateEntries(file.entries, false) };
}

// Live records use the same validators as backups but keep running deadlines.
// Unknown PLōS records are carried over verbatim for forward compatibility.
export function validateWorkspace(records: Record<string, string>) {
  const rows = Object.entries(records);
  for (const [key, value] of rows) {
    check(key.startsWith("plos:") && typeof value === "string");
  }
  validateEntries(rows.filter(([key]) => isBackupKey(key)), true);
}

function validateEntries(rows: unknown[], live: boolean) {
  const entries = new Map<string, string>();
  const summary = {
    names: [] as string[], goals: 0, reviews: 0, plans: 0, sessions: 0, loops: 0,
    preferences: defaults, timerStatus: "idle", theme: "system",
  };
  for (const entry of rows) {
    check(Array.isArray(entry) && entry.length === 2);
    const [key, raw] = entry;
    check(typeof key === "string" && typeof raw === "string" && !entries.has(key));
    entries.set(key, raw);
    if (key === subjects) {
      const list = parseSubjects(raw);
      check(list);
      summary.names = list.map(item => item.name);
      summary.goals = list.filter(item => item.targetMinutes).length;
      summary.reviews = list.reduce((sum, item) => sum + (item.reviews?.length ?? 0), 0);
    } else if (key === appearanceKey) {
      check(raw === "dark" || raw === "light");
      summary.theme = raw;
    } else {
      const value = JSON.parse(raw);
      check(value && typeof value === "object");
      if (key === settings) {
        check(validSettings(value));
        summary.preferences = value;
      } else if (key === sidebar) {
        check(Number.isInteger(value.expanded) && value.expanded >= MIN_EXPANDED &&
          value.expanded <= MAX_WIDTH && typeof value.collapsed === "boolean");
      } else if (key === timer) {
        check(value.version === 1 && isLoopState(value.state) && (live || value.state.status !== "running") &&
          (value.session == null || isFocusSession(value.session)));
        summary.timerStatus = value.state.status;
      } else {
        check(typeof value.id === "string" && value.id.length);
        if (key === plan + value.id) {
          check(typeof value.subjectName === "string" && typeof value.time === "string" &&
            typeof value.day === "string" && validDetails(value));
          summary.plans++;
        } else {
          check(typeof value.completedAt === "number" && Number.isFinite(new Date(value.completedAt).getTime()));
          if (key === focus + value.id) {
            check(Number.isSafeInteger(value.duration) && value.duration > 0 && isFocusSession(value));
            summary.sessions++;
          } else {
            check(key === loop + value.id);
            summary.loops++;
          }
        }
      }
    }
  }
  return { summary, entries };
}

export function exportBackup(storage: LocalData, now = Date.now()) {
  const entries = read(storage);
  if (!entries.size) throw new Error("No saved data");
  const raw = entries.get(timer);
  if (raw) {
    const saved = JSON.parse(raw);
    if (isLoopState(saved.state) && saved.state.status === "running") {
      // Let the live store record an expired phase before taking a snapshot.
      check(saved.state.deadline > now);
      entries.set(timer, JSON.stringify({ ...saved, state: pause(saved.state, now) }));
    }
  }
  const text = JSON.stringify({ format: "PLoS", version: 1, createdAt: new Date(now).toISOString(), entries: [...entries] });
  previewBackup(text);
  return text;
}

function replace(storage: LocalData, data: Map<string, string>) {
  const current = read(storage);
  for (const key of current.keys()) {
    if (!data.has(key)) storage.removeItem(key);
  }
  for (const [key, value] of data) {
    if (current.get(key) !== value) storage.setItem(key, value);
  }
}

export function restoreBackup(storage: LocalData, text: string) {
  const { entries } = previewBackup(text);
  const original = read(storage);
  try {
    replace(storage, entries);
  } catch {
    try {
      replace(storage, original);
    } catch {
      throw new Error("Restore failed and some original data could not be recovered. Keep your backup file.");
    }
    throw new Error("Restore failed. Your original data is unchanged. Check available storage.");
  }
}

export async function restoreWorkspace(text: string) {
  const store = desktopStorage();
  if (!store) return restoreBackup(workspaceStorage(), text);
  const { entries } = previewBackup(text);
  const changes: Changes = Object.fromEntries(entries);
  for (const key of read(store).keys()) {
    if (!entries.has(key)) changes[key] = null;
  }
  try {
    await store.replace(changes);
  } catch {
    throw new Error("Restore could not be confirmed. Check disk space and reopen PLōS before retrying.");
  }
}
