// React callback ref. Observe only direct row removals, never timer or text updates.
export function listMotion(list: HTMLElement | null) {
  if (!list) return;
  const observer = new MutationObserver(records => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const record of records) {
      if (!record.removedNodes.length) continue;
      const next = record.nextSibling;
      if (next instanceof HTMLElement && next.parentElement === list) {
        next.animate(
          [{ translate: "0 6px", opacity: 0.65 }, { translate: "0 0", opacity: 1 }],
          { duration: 170, easing: "ease-out" },
        );
        break;
      }
    }
  });
  observer.observe(list, { childList: true });
  return () => observer.disconnect();
}
