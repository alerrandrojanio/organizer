import {
  CalendarDays,
  CheckCircle2,
  Download,
  Flag,
  Lightbulb,
  Timer,
  TriangleAlert,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { buttonClasses } from "@/components/ui/button";
import { calendarHref } from "@/lib/calendar-views";
import {
  formatLongDate,
  formatShortDate,
  formatTimeRange,
  formatWeekRange,
} from "@/lib/dates";
import { EVENT_COLOR_STYLES } from "@/lib/event-colors";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { getWeeklyReview } from "@/server/data/review-data";

export const metadata: Metadata = { title: "Revisão" };

export default function ReviewPage() {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
      <Suspense fallback={<ReviewSkeleton />}>
        <Review />
      </Suspense>
    </div>
  );
}

function horas(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

async function Review() {
  const r = await getWeeklyReview();

  return (
    <>
      <PageHeader
        label="Revisão"
        title={`Semana de ${formatWeekRange(r.weekStart)}`}
        actions={
          <a
            href="/api/export"
            className={buttonClasses({ variant: "outline", className: "h-10" })}
          >
            <Download className="size-4" />
            Exportar dados
          </a>
        }
      />

      <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icone={<CheckCircle2 className="size-5 text-success" />}
          valor={r.completed.length}
          rotulo="tarefas concluídas"
        />
        <Stat
          icone={<TriangleAlert className="size-5 text-danger" />}
          valor={r.overdue.length}
          rotulo="tarefas atrasadas"
        />
        <Stat
          icone={<Timer className="size-5 text-accent-text" />}
          valor={horas(r.thisWeekFocusMinutes)}
          rotulo={`em blocos de foco · ${r.thisWeekEventCount} eventos na semana`}
        />
        <Stat
          icone={<Lightbulb className="size-5 text-accent-text" />}
          valor={r.ideas.length}
          rotulo="ideias capturadas"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao titulo="Concluídas nesta semana">
          {r.completed.length === 0 ? (
            <Vazio>Nada concluído ainda. Ainda dá tempo!</Vazio>
          ) : (
            <Lista>
              {r.completed.map((t) => (
                <Linha key={t.id} href={`${ROUTES.work}?task=${t.id}`}>
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                  <span className="min-w-0 flex-1 truncate" title={t.title}>
                    {t.title}
                  </span>
                </Linha>
              ))}
            </Lista>
          )}
        </Secao>

        <Secao titulo="Atrasadas — decida o que fazer">
          {r.overdue.length === 0 ? (
            <Vazio>Nenhum prazo estourado.</Vazio>
          ) : (
            <Lista>
              {r.overdue.map((t) => (
                <Linha key={t.id} href={`${ROUTES.work}?task=${t.id}`}>
                  <Flag
                    className={cn(
                      "size-4 shrink-0 text-danger",
                      t.priority && "fill-current",
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate" title={t.title}>
                    {t.title}
                  </span>
                  <span className="shrink-0 text-xs whitespace-nowrap text-danger">
                    prazo {formatShortDate(t.dueDate).slice(0, 5)}
                  </span>
                </Linha>
              ))}
            </Lista>
          )}
        </Secao>

        <Secao titulo="Ideias da semana">
          {r.ideas.length === 0 ? (
            <Vazio>Nenhuma ideia nova nesta semana.</Vazio>
          ) : (
            <Lista>
              {r.ideas.map((i) => (
                <Linha
                  key={i.id}
                  href={`${ROUTES.ideas}?q=${encodeURIComponent(i.title)}`}
                >
                  <Lightbulb className="size-4 shrink-0 text-accent-text" />
                  <span className="min-w-0 flex-1 truncate" title={i.title}>
                    {i.title}
                  </span>
                  {i.tags.length > 0 ? (
                    <span className="max-w-32 shrink-0 truncate text-xs text-muted-foreground">
                      {i.tags.map((t) => `#${t}`).join(" ")}
                    </span>
                  ) : null}
                </Linha>
              ))}
            </Lista>
          )}
        </Secao>

        <Secao
          titulo={`Próxima semana · ${formatWeekRange(r.nextWeekStart)}`}
          acao={
            <Link
              href={calendarHref("week", r.nextWeekStart)}
              className="text-xs font-medium text-accent-text hover:underline"
            >
              Abrir na agenda
            </Link>
          }
        >
          {r.nextWeek.length === 0 ? (
            <Vazio>Semana livre por enquanto.</Vazio>
          ) : (
            <Lista>
              {r.nextWeek.map((e) => (
                <Linha key={e.key} href={calendarHref("day", e.date)}>
                  <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                  <span
                    className={cn(
                      "size-2.5 shrink-0 rounded-full border",
                      EVENT_COLOR_STYLES[e.color].swatch,
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate" title={e.title}>
                    {e.title}
                  </span>
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {formatLongDate(e.date).split(",")[0].slice(0, 3)}{" "}
                    {formatTimeRange(e.startMinute, e.endMinute)}
                  </span>
                </Linha>
              ))}
            </Lista>
          )}
        </Secao>
      </div>
    </>
  );
}

function Stat({
  icone,
  valor,
  rotulo,
}: {
  icone: ReactNode;
  valor: ReactNode;
  rotulo: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-3xl border border-border bg-surface p-5">
      {icone}
      <p className="text-3xl font-semibold tracking-tight tabular-nums">
        {valor}
      </p>
      <p className="text-sm text-muted-foreground">{rotulo}</p>
    </div>
  );
}

function Secao({
  titulo,
  acao,
  children,
}: {
  titulo: string;
  acao?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-3xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="truncate text-base font-semibold" title={titulo}>
          {titulo}
        </h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

function Lista({ children }: { children: ReactNode }) {
  return (
    <ul className="-mx-2 flex max-h-80 flex-col overflow-y-auto">{children}</ul>
  );
}

function Linha({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-2 text-sm hover:bg-surface-muted"
      >
        {children}
      </Link>
    </li>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function ReviewSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-8">
      <div className="h-16 w-80 rounded-xl bg-surface-muted" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-36 rounded-3xl border border-border bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
