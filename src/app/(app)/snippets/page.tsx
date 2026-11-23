import { FileCode2, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { PendingSnippets } from "@/components/snippets/pending-snippets";
import { buttonClasses } from "@/components/ui/button";
import { formatShortDate } from "@/lib/dates";
import { ROUTES } from "@/lib/routes";
import { expiryLabel } from "@/lib/snippets";
import { getSnippets } from "@/server/data/snippets-data";

export const metadata: Metadata = { title: "Snippets" };

export default function SnippetsPage() {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
      <PageHeader
        label="Snippets"
        title="Textos e códigos"
        actions={
          <Link href={`${ROUTES.snippets}/new`} className={buttonClasses()}>
            <Plus className="size-4" />
            Novo snippet
          </Link>
        }
      />
      <PendingSnippets />
      <Suspense fallback={<ListSkeleton />}>
        <SnippetsList />
      </Suspense>
    </div>
  );
}

async function SnippetsList() {
  const snippets = await getSnippets();

  if (snippets.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border-strong px-6 py-16 text-center">
        <FileCode2 className="size-8 text-muted-foreground" strokeWidth={1.5} />
        <p className="font-medium">Nenhum snippet ainda</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Guarde textos e códigos grandes com segurança: o conteúdo fica
          criptografado e pode apagar sozinho depois de um prazo.
        </p>
        <Link
          href={`${ROUTES.snippets}/new`}
          className={buttonClasses({ className: "mt-2" })}
        >
          <Plus className="size-4" />
          Criar o primeiro
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {snippets.map((s) => {
        const titulo = s.description ?? s.files[0]?.filename ?? "Sem título";
        return (
          <li key={s.id} className="min-w-0">
            <Link
              href={`${ROUTES.snippets}/${s.id}`}
              className="flex h-full min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-border-strong hover:bg-surface-muted/40"
            >
              <h2 className="truncate font-medium" title={titulo}>
                {titulo}
              </h2>
              <ul className="flex min-w-0 flex-wrap gap-1.5">
                {s.files.slice(0, 4).map((f, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: nomes podem repetir; a ordem é estável.
                    key={i}
                    className="max-w-full truncate rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-muted-foreground"
                    title={f.filename}
                  >
                    {f.filename}
                  </li>
                ))}
                {s.files.length > 4 ? (
                  <li className="px-1 py-0.5 text-xs text-muted-foreground">
                    +{s.files.length - 4}
                  </li>
                ) : null}
              </ul>
              <p className="mt-auto truncate text-xs text-muted-foreground">
                {formatShortDate(s.createdDay)} · {expiryLabel(s.expiresAt)}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div className="grid animate-pulse gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-28 rounded-2xl border border-border bg-surface"
        />
      ))}
    </div>
  );
}
