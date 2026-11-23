import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { BackLink } from "@/components/snippets/back-link";
import { SnippetEditor } from "@/components/snippets/snippet-editor";
import { ROUTES } from "@/lib/routes";
import { expiryLabel } from "@/lib/snippets";
import { getSnippet } from "@/server/data/snippets-data";

export const metadata: Metadata = { title: "Editar snippet" };

export default function EditSnippetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
      <PageHeader
        label="Snippets"
        title="Editar snippet"
        leading={
          <Suspense fallback={<BackLink href={ROUTES.snippets} />}>
            <Back params={params} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-2xl border border-border bg-surface" />
        }
      >
        <Editor params={params} />
      </Suspense>
    </div>
  );
}

async function Back({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <BackLink href={`${ROUTES.snippets}/${id}`} label="Voltar para o snippet" />
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const snippet = await getSnippet(id);
  if (!snippet) notFound();
  return (
    <SnippetEditor
      snippet={snippet}
      currentExpiryText={expiryLabel(snippet.expiresAt)}
    />
  );
}
