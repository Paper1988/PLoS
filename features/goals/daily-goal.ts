export function localDay(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function subscribeDay(notify: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    timer = window.setTimeout(schedule, midnight.getTime() - now.getTime());
    notify();
  }

  schedule();
  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("focus", schedule);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
    window.removeEventListener("focus", schedule);
  };
}
