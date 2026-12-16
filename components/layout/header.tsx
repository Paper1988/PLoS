"use client";

import { ThemePicker } from "./theme-picker";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MiniTimer } from "@/features/focus/components/mini-timer";

import {
  NAVIGATION,
  SECONDARY_NAVIGATION,
} from "@/config/navigation";

const ITEMS = [
  ...NAVIGATION,
  ...SECONDARY_NAVIGATION,
];

export function Header() {
  const pathname = usePathname();

  const currentPage = ITEMS.find(
    (item) =>
      pathname === item.href ||
      (item.href !== "/" &&
        pathname.startsWith(`${item.href}/`)),
  );

  return (
    <header className="sticky top-0 z-10
      border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="flex h-16 items-center
        justify-between px-6">
        <h1 key={pathname} className="motion-enter text-sm font-medium">
          {currentPage?.label ?? "PLōS"}
        </h1>

        <div className="flex items-center gap-4">
          {currentPage?.href !== "/focus" && <MiniTimer />}
          <ThemePicker />

          <span className="hidden text-xs text-muted sm:inline">
            Personal workspace
          </span>
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="flex gap-2 overflow-x-auto
          px-4 pb-3 md:hidden"
      >
        {ITEMS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={
              currentPage?.href === href
                ? "page"
                : undefined
            }
            className={`shrink-0 rounded-lg px-3 py-2
              text-xs font-medium ${
                currentPage?.href === href
                  ? "bg-primary/30"
                  : "text-muted"
              }`}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
