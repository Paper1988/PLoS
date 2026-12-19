"use client";

import { version } from "../../package.json";
import { UpdateHint } from "@/features/desktop/update-panel";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { Logo } from "@/components/brand/logo";
import { NAVIGATION, SECONDARY_NAVIGATION, type NavigationItem } from "@/config/navigation";
import { sidebarWidthStore as store, dragWidth, MAX_WIDTH, MIN_EXPANDED, RAIL_WIDTH } from "./sidebar-width";

function SidebarItem({ item, compact }: { item: NavigationItem; compact: boolean }) {
  const pathname = usePathname();
  const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
  const Icon = item.icon;

  return (
    <Link href={item.href} aria-current={isActive ? "page" : undefined}
      title={compact ? item.label : undefined}
      className={`flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors
        ${compact ? "justify-center" : "gap-3 px-3"}
        ${isActive ? "bg-primary/30 text-foreground" : "text-muted hover:bg-primary/10 hover:text-foreground"}`}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      <span className={compact ? "sr-only" : "motion-enter"}>{item.label}</span>
    </Link>
  );
}

export function Sidebar() {
  const preference = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const savedWidth = preference.collapsed ? RAIL_WIDTH : preference.expanded;
  const [preview, setPreview] = useState<number | null>(null);
  const drag = useRef<{ id: number; startX: number; startWidth: number } | null>(null);
  const width = preview ?? savedWidth;
  const compact = width === RAIL_WIDTH;

  function toggle() {
    store.setWidth(preference.collapsed ? preference.expanded : RAIL_WIDTH);
  }

  function pointerWidth(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    return start?.id === event.pointerId ? dragWidth(start.startWidth + event.clientX - start.startX) : null;
  }

  function cancelDrag() {
    drag.current = null;
    setPreview(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = width <= MIN_EXPANDED ? RAIL_WIDTH : Math.max(MIN_EXPANDED, width - 16); break;
      case "ArrowRight": next = compact ? MIN_EXPANDED : Math.min(MAX_WIDTH, width + 16); break;
      case "Home": next = RAIL_WIDTH; break;
      case "End": next = MAX_WIDTH; break;
      case "Enter": event.preventDefault(); toggle(); return;
      default: return;
    }
    event.preventDefault();
    store.setWidth(next);
  }

  const toggleLabel = compact ? "Expand sidebar" : "Collapse sidebar";
  const ToggleIcon = compact ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside id="workspace-sidebar" aria-label="Workspace sidebar" style={{ width }} data-animate={preview === null ? "" : undefined}
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface md:flex
        ${preview !== null ? "select-none" : ""}`}>
      <div className={`flex min-h-0 flex-1 flex-col overflow-y-auto py-5 ${compact || width < 200 ? "px-2" : "px-5"}`}>
        <div className={`mb-8 flex gap-2 ${compact ? "flex-col items-center" : "items-center justify-between"}`}>
          <Link href="/" aria-label="PLōS home"><Logo compact={compact} /></Link>
          <button type="button" onClick={toggle} aria-label={toggleLabel} title={toggleLabel}
            aria-controls="workspace-sidebar" aria-expanded={!compact}
            className="rounded-lg p-2 text-muted hover:bg-primary/15 hover:text-foreground">
            <ToggleIcon size={18} strokeWidth={1.75} />
          </button>
        </div>
        {!compact && <p className="motion-enter mb-3 px-3 text-xs font-medium tracking-widest text-muted">WORKSPACE</p>}
        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {NAVIGATION.map(item => <SidebarItem key={item.href} item={item} compact={compact} />)}
        </nav>
        <div className="mt-auto border-t border-border pt-4">
          <UpdateHint compact={compact} />
          <nav aria-label="Settings navigation">
            {SECONDARY_NAVIGATION.map(item => <SidebarItem key={item.href} item={item} compact={compact} />)}
          </nav>
          {!compact && <p className="motion-enter mt-5 px-3 text-xs text-muted">PLōS · v{version}</p>}
        </div>
      </div>
      <div role="separator" tabIndex={0} aria-label="Sidebar width" aria-controls="workspace-sidebar"
        aria-orientation="vertical" aria-valuemin={RAIL_WIDTH} aria-valuemax={MAX_WIDTH}
        aria-valuenow={width} aria-valuetext={compact ? "Icons only" : `${width} pixels`}
        title="Drag to resize sidebar" onKeyDown={onKeyDown}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, startX: event.clientX, startWidth: width };
          setPreview(width);
        }}
        onPointerMove={event => {
          const next = pointerWidth(event);
          if (next !== null) setPreview(next);
        }}
        onPointerUp={event => {
          const next = pointerWidth(event);
          if (next !== null) store.setWidth(next);
          cancelDrag();
        }}
        onLostPointerCapture={cancelDrag} onPointerCancel={cancelDrag}
        className="group absolute inset-y-0 -right-1 z-20 flex w-2 touch-none cursor-col-resize select-none justify-center focus-visible:outline-none">
        <span className={`w-0.5 group-hover:bg-primary group-focus-visible:bg-foreground ${preview !== null ? "bg-primary" : ""}`} />
      </div>
    </aside>
  );
}
