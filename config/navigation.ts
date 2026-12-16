import {
  LayoutDashboard,
  Timer,
  CalendarDays,
  BookOpen,
  Layers,
  ChartNoAxesCombined,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const NAVIGATION: NavigationItem[] = [
  {
    label: "Today",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    label: "Focus",
    href: "/focus",
    icon: Timer,
  },
  {
    label: "Planner",
    href: "/planner",
    icon: CalendarDays,
  },
  {
    label: "Subjects",
    href: "/subjects",
    icon: BookOpen,
  },
  {
    label: "Reviews",
    href: "/reviews",
    icon: Layers,
  },
  {
    label: "Insights",
    href: "/insights",
    icon: ChartNoAxesCombined,
  },
];

export const SECONDARY_NAVIGATION: NavigationItem[] = [
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
  },
];
