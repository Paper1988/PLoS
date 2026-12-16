"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { chooseTheme, useAppearance } from "./use-appearance";

export function ThemePicker() {
  const theme = useAppearance();
  const Icon = theme === "system" ? Monitor : theme === "dark" ? Moon : Sun;

  return (
    <label title="Appearance" className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-primary/15 hover:text-foreground focus-within:ring-2 focus-within:ring-primary">
      <Icon className="motion-swap" aria-hidden="true" size={18} strokeWidth={1.75} />
      <select aria-label="Appearance" value={theme} onChange={event => chooseTheme(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
