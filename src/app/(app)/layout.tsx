import { type ReactNode, Suspense } from "react";
import { CommandPalette } from "@/components/app-shell/command-palette";
import { EventReminders } from "@/components/app-shell/event-reminders";
import { OverdueBadge } from "@/components/app-shell/overdue-badge";
import { Sidebar } from "@/components/app-shell/sidebar";
import { TimeZoneSync } from "@/components/app-shell/time-zone-sync";
import { SnippetQueueSync } from "@/components/snippets/snippet-queue-sync";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar
        workBadge={
          // Lê o banco por usuário: entra depois da casca estática.
          <Suspense fallback={null}>
            <OverdueBadge />
          </Suspense>
        }
      />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-24 sm:px-8 md:pt-10 md:pb-10 lg:px-10">
        {children}
      </main>
      <CommandPalette />
      <EventReminders />
      <TimeZoneSync />
      <SnippetQueueSync />
    </div>
  );
}
