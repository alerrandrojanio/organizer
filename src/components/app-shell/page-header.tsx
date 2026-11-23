import type { ReactNode } from "react";

/** Cabeçalho das telas: rótulo pequeno em roxo + título grande (como no design). */
export function PageHeader({
  label,
  title,
  actions,
  leading,
}: {
  label: string;
  title: string;
  actions?: ReactNode;
  /** Elemento à esquerda do título (ex.: botão de voltar). */
  leading?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="relative flex min-w-0 items-center gap-3">
        {leading ? (
          // Em telas largas, vai para a margem à esquerda e o título fica
          // alinhado com o conteúdo; nas estreitas, fica ao lado do título.
          <div className="shrink-0 xl:absolute xl:top-[22px] xl:right-full xl:mr-3">
            {leading}
          </div>
        ) : null}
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
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
