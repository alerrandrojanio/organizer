import type { ReactNode } from "react";

/** Cabeçalho das telas: rótulo pequeno em roxo + título grande (como no design). */
export function PageHeader({
  label,
  title,
  actions,
}: {
  label: string;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-[0.12em] text-accent-text uppercase">
          {label}
        </p>
        <h1
          className="mt-1 truncate text-3xl font-semibold tracking-tight sm:text-4xl"
          title={title}
        >
          {title}
        </h1>
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
