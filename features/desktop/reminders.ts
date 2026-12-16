import { localDay } from "../goals/daily-goal";
import { readPlan } from "../planner/storage/plan-storage";
import { parseSubjects, readSubjects } from "../subjects/storage/subject-storage";
import { readHistory } from "../focus/storage/session-history";
import type { TimerSettings } from "../focus/storage/timer-settings";

export function checkReminders(
  settings: TimerSettings, activePlan: string | undefined, now: Date,
  send: (title: string, body: string) => void,
) {
  const today = localDay(now);
  const key = "plos:desktop-reminders:v1";
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null");
    const sent = new Set<string>(saved?.day === today && Array.isArray(saved.ids) ? saved.ids : []);
    function once(id: string, title: string, body: string) {
      if (sent.has(id)) return;
      send(title, body);
      sent.add(id);
      window.localStorage.setItem(key, JSON.stringify({ day: today, ids: [...sent] }));
    }

    if (settings.reviewNotifications && now.getHours() >= 9 && !sent.has("reviews")) {
      const subjects = parseSubjects(readSubjects());
      const due = subjects?.reduce((total, s) =>
        total + (s.reviews?.filter(item => item.due <= today).length ?? 0), 0);
      if (due) once("reviews", "Reviews due", `${due} ${due === 1 ? "card is" : "cards are"} ready to review.`);
    }
    if (!settings.planNotifications) return;
    const upcoming = readPlan()?.filter(plan => {
      const start = new Date(plan.day + "T" + plan.time).getTime();
      const until = start - now.getTime();
      return plan.id !== activePlan && until > 0 && until <= 300_000 && !sent.has(plan.id + ":" + start);
    });
    if (!upcoming?.length) return;
    const history = readHistory();
    if (!history) return;
    const completed = new Set(history.sessions.map(s => s.plannedSessionId));
    for (const plan of upcoming) {
      if (completed.has(plan.id)) continue;
      const start = new Date(plan.day + "T" + plan.time).getTime();
      once(plan.id + ":" + start, "Study session soon", `${plan.subjectName} · ${plan.time}`);
    }
  } catch (error) {
    console.warn("Could not check PLōS reminders", error);
  }
}
