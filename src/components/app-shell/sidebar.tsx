"use client";

import {
  CalendarDays,
  Check,
  ClipboardCheck,
  FileCode2,
  Kanban,
  Lightbulb,
  Search,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { OPEN_COMMAND_PALETTE } from "./command-palette";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

const NAV = [
  { href: ROUTES.calendar, label: "Agenda", icon: CalendarDays },
  { href: ROUTES.work, label: "Trabalho", icon: Kanban },
  { href: ROUTES.ideas, label: "Ideias", icon: Lightbulb },
  { href: ROUTES.snippets, label: "Snippets", icon: FileCode2 },
  { href: ROUTES.review, label: "Revisão", icon: ClipboardCheck },
] as const;

/**
 * Navegação principal: coluna estreita à esquerda no desktop (como no design)
 * e barra fixa embaixo no celular.
 */
export function Sidebar({ workBadge }: { workBadge?: ReactNode }) {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-border bg-sidebar px-1 md:sticky md:top-0 md:h-dvh md:w-21 md:shrink-0 md:flex-col md:justify-start md:gap-6 md:border-t-0 md:border-r md:px-0 md:py-5"
    >
      <Link
        href={ROUTES.calendar}
        aria-label="Organizer — início"
        className="hidden size-9 place-items-center rounded-xl bg-accent text-accent-foreground shadow-sm md:grid"
      >
        <Check className="size-5" strokeWidth={2.5} />
      </Link>

      {/* A URL só existe na requisição: o item ativo entra depois do shell estático. */}
      <Suspense fallback={<NavList pathname={null} workBadge={workBadge} />}>
        <ActiveNavList workBadge={workBadge} />
      </Suspense>

      <div className="flex items-center gap-1 md:mt-auto md:flex-col md:gap-3">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE))}
          aria-label="Buscar ou criar (Ctrl+K)"
          title="Buscar ou criar (Ctrl+K)"
          className="grid size-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          <Search className="size-[18px]" strokeWidth={1.75} />
        </button>
        <div className="hidden md:block">
          <ThemeToggle />
        </div>
        <UserMenu />
      </div>
    </nav>
  );
}

function ActiveNavList({ workBadge }: { workBadge?: ReactNode }) {
  return <NavList pathname={usePathname()} workBadge={workBadge} />;
}

function NavList({
  pathname,
  workBadge,
}: {
  pathname: string | null;
  workBadge?: ReactNode;
}) {
  return (
    <ul className="flex items-center gap-0.5 md:flex-col md:gap-2">
      {NAV.map(({ href, label, icon: Icon }) => {
        const ativo = pathname?.startsWith(href) ?? false;
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "relative flex w-14 flex-col items-center gap-1 rounded-xl border border-transparent px-1 py-2 text-[10px] transition-colors sm:w-16 md:text-[11px]",
                ativo
                  ? "border-border bg-surface text-accent-text shadow-sm"
                  : "text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground",
              )}
            >
              <Icon className="size-5" strokeWidth={1.75} />
              {label}
              {href === ROUTES.work ? workBadge : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
