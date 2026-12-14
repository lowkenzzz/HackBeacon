import { Link, useRouterState } from "@tanstack/react-router";
import {
  BellRing,
  Bookmark,
  CalendarDays,
  FolderGit2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import { RadarMark, Wordmark } from "@/components/brand";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useBackendHealth, useProfile } from "@/hooks/use-profile";
import { useSaved } from "@/hooks/use-saved";
import { API_BASE, api, queryKeys } from "@/lib/api";
import { setSidebarCollapsed, useSidebarCollapsed } from "@/lib/storage";
import { cn } from "@/lib/utils";

type NavPath = "/discover" | "/portfolio" | "/saved" | "/calendar" | "/reminders" | "/profile";

interface NavItem {
  to: NavPath;
  label: string;
  short: string;
  icon: LucideIcon;
}

const NAV: NavItem[] = [
  { to: "/discover", label: "Discover", short: "Discover", icon: Radar },
  { to: "/portfolio", label: "My portfolio", short: "Portfolio", icon: FolderGit2 },
  { to: "/saved", label: "Saved events", short: "Saved", icon: Bookmark },
  { to: "/calendar", label: "Calendar", short: "Calendar", icon: CalendarDays },
  { to: "/reminders", label: "Reminders", short: "Reminders", icon: BellRing },
  { to: "/profile", label: "Profile", short: "Profile", icon: UserRound },
];

function useActivePath(): string {
  return useRouterState({ select: (s) => s.location.pathname });
}

function isActive(pathname: string, to: string): boolean {
  if (to === "/discover" && pathname.startsWith("/events/")) return true;
  return pathname === to || pathname.startsWith(`${to}/`);
}

function useNavCounts() {
  const { profileId } = useProfile();
  const saved = useSaved(profileId);
  const reminders = useQuery({
    queryKey: queryKeys.reminders(profileId ?? "none", 14),
    queryFn: () => api.getReminders(profileId ?? "", 14),
    enabled: Boolean(profileId),
    retry: false,
  });
  const counts: Partial<Record<NavPath, number>> = {};
  if (saved.query.data) counts["/saved"] = saved.query.data.events.length;
  if (reminders.data) counts["/reminders"] = reminders.data.reminders.length;
  return counts;
}

function NavList({
  collapsed,
  layoutId,
  onNavigate,
}: {
  collapsed: boolean;
  layoutId: string;
  onNavigate?: () => void;
}) {
  const pathname = useActivePath();
  const counts = useNavCounts();

  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map((item) => {
        const active = isActive(pathname, item.to);
        const count = counts[item.to];
        const link = (
          <Link
            to={item.to}
            {...(onNavigate ? { onClick: onNavigate } : {})}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex h-9 items-center gap-3 rounded-md px-2.5 text-sm outline-hidden transition-colors",
              "focus-visible:ring-1 focus-visible:ring-ring",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-md border border-border-strong bg-surface-3/70 shadow-[inset_0_1px_0_0_oklch(1_0_0/5%)]"
                transition={{ type: "spring", stiffness: 520, damping: 42 }}
              />
            ) : (
              <span className="absolute inset-0 rounded-md bg-surface-2 opacity-0 transition-opacity group-hover:opacity-100" />
            )}
            <item.icon
              className={cn(
                "relative size-4 shrink-0 transition-colors",
                active && "text-brand-text",
              )}
              aria-hidden
            />
            {collapsed ? (
              <span className="sr-only">{item.label}</span>
            ) : (
              <span className="relative min-w-0 flex-1 truncate font-medium">{item.label}</span>
            )}
            {!collapsed && typeof count === "number" && count > 0 ? (
              <span className="data relative rounded border border-border bg-background/60 px-1.5 text-[11px] leading-[18px] text-muted-foreground">
                {count}
              </span>
            ) : null}
            {collapsed && typeof count === "number" && count > 0 ? (
              <span
                className="absolute top-1.5 right-2.5 size-1.5 rounded-full bg-brand"
                aria-hidden
              />
            ) : null}
          </Link>
        );
        return collapsed ? (
          <Tooltip key={item.to}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right" sideOffset={10}>
              {item.label}
              {typeof count === "number" && count > 0 ? ` · ${count}` : ""}
            </TooltipContent>
          </Tooltip>
        ) : (
          <div key={item.to}>{link}</div>
        );
      })}
    </nav>
  );
}

function BackendStatus({ collapsed }: { collapsed: boolean }) {
  const health = useBackendHealth();
  const state = health.isSuccess ? "up" : health.isError ? "down" : "checking";
  const label =
    state === "up"
      ? "Backend connected"
      : state === "down"
        ? "Backend offline"
        : "Checking backend";
  const dot = (
    <span className="relative flex size-2 shrink-0">
      {state === "up" ? (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/50 [animation-duration:2.4s]" />
      ) : null}
      <span
        className={cn(
          "relative inline-flex size-2 rounded-full",
          state === "up" ? "bg-success" : state === "down" ? "bg-danger" : "bg-subtle",
        )}
      />
    </span>
  );
  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="flex h-8 items-center justify-center" role="status" aria-label={label}>
            {dot}
          </span>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={10}>
          {label} · {API_BASE}
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <div className="flex items-center gap-2.5 px-2.5 py-1.5" role="status">
      {dot}
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className="data truncate text-[11px] text-subtle">
          {API_BASE.replace(/^https?:\/\//, "")}
        </p>
      </div>
    </div>
  );
}

function ProfileChip({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { data } = useProfile();
  const name = data?.profile.name ?? "Guest";
  const initial = name.trim().charAt(0).toUpperCase() || "G";
  return (
    <Link
      to="/profile"
      {...(onNavigate ? { onClick: onNavigate } : {})}
      className={cn(
        "flex items-center gap-2.5 rounded-md p-1.5 transition-colors hover:bg-surface-2",
        collapsed && "justify-center",
      )}
      aria-label={`Profile: ${name}`}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-brand/30 bg-brand-soft text-xs font-semibold text-brand-text">
        {initial}
      </span>
      {collapsed ? null : (
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium text-foreground">{name}</span>
          <span className="block truncate text-[11px] text-subtle">
            Guest profile{data?.profile.institution ? ` · ${data.profile.institution}` : ""}
          </span>
        </span>
      )}
    </Link>
  );
}

function DesktopSidebar() {
  const collapsed = useSidebarCollapsed();
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex",
        "transition-[width] duration-200 ease-out",
        collapsed ? "w-[60px]" : "w-[248px]",
      )}
    >
      <div
        className={cn("flex h-14 items-center gap-2.5 px-3.5", collapsed && "justify-center px-0")}
      >
        <Link
          to="/discover"
          className="flex items-center gap-2.5 rounded-md"
          aria-label="HackRadar home"
        >
          <RadarMark />
          {collapsed ? null : <Wordmark />}
        </Link>
        {collapsed ? null : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            className="ml-auto flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-foreground"
            aria-label="Collapse sidebar"
          >
            <Toggle className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <div className={cn("flex-1 overflow-y-auto px-2.5 pt-2", collapsed && "px-2")}>
        {collapsed ? null : <p className="eyebrow px-2.5 pb-2">Workspace</p>}
        <NavList collapsed={collapsed} layoutId="nav-active-desktop" />
      </div>
      <div className={cn("space-y-1 border-t border-sidebar-border p-2.5", collapsed && "p-2")}>
        {collapsed ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            className="flex h-8 w-full items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-foreground"
            aria-label="Expand sidebar"
          >
            <Toggle className="size-4" aria-hidden />
          </button>
        ) : null}
        <BackendStatus collapsed={collapsed} />
        <ProfileChip collapsed={collapsed} />
      </div>
    </aside>
  );
}

function TopBar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md lg:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className="-ml-1.5 flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            aria-label="Open navigation"
          >
            <Menu className="size-[18px]" aria-hidden />
          </button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="flex w-[280px] flex-col gap-0 border-r border-sidebar-border bg-sidebar p-0 sm:max-w-[280px]"
        >
          <SheetTitle className="flex h-14 items-center gap-2.5 px-4">
            <RadarMark />
            <Wordmark />
          </SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <div className="flex-1 overflow-y-auto px-2.5 pt-2">
            <NavList collapsed={false} layoutId="nav-active-sheet" onNavigate={close} />
          </div>
          <div className="space-y-1 border-t border-sidebar-border p-2.5">
            <BackendStatus collapsed={false} />
            <ProfileChip collapsed={false} onNavigate={close} />
          </div>
        </SheetContent>
      </Sheet>
      <Link to="/discover" className="flex items-center gap-2.5" aria-label="HackRadar home">
        <RadarMark className="size-6" />
        <Wordmark />
      </Link>
      <div className="ml-auto">
        <ProfileChip collapsed />
      </div>
    </div>
  );
}

function BottomTabs() {
  const pathname = useActivePath();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      {NAV.slice(0, 5).map((item) => {
        const active = isActive(pathname, item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-14 flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition-colors",
              active ? "text-foreground" : "text-subtle",
            )}
          >
            {active ? (
              <motion.span
                layoutId="tab-active"
                className="absolute top-0 h-px w-8 bg-brand"
                transition={{ type: "spring", stiffness: 520, damping: 42 }}
              />
            ) : null}
            <item.icon className={cn("size-[18px]", active && "text-brand-text")} aria-hidden />
            {item.short}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex min-h-dvh w-full bg-background">
        <DesktopSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pt-8 pb-28 sm:px-6 md:pb-16 lg:px-10 lg:pt-12">
            {children}
          </main>
        </div>
        <BottomTabs />
      </div>
    </TooltipProvider>
  );
}
