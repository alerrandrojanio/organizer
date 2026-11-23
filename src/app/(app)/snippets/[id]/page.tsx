import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { BackLink } from "@/components/snippets/back-link";
import { SnippetView } from "@/components/snippets/snippet-view";
import { ROUTES } from "@/lib/routes";
import { expiryLabel } from "@/lib/snippets";
import { getSnippet, getSnippetShares } from "@/server/data/snippets-data";

export const metadata: Metadata = { title: "Snippet" };

export default function SnippetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
      <Suspense fallback={<Skeleton />}>
        <Snippet params={params} />
      </Suspense>
    </div>
  );
}

async function Snippet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [snippet, shares] = await Promise.all([
    getSnippet(id),
    getSnippetShares(id),
  ]);
  if (!snippet) notFound();

  return (
    <>
      <PageHeader
        leading={<BackLink href={ROUTES.snippets} />}
        label="Snippet"
        title={snippet.description ?? snippet.files[0]?.filename ?? "Snippet"}
      />
      <SnippetView
        snippet={snippet}
        expiryText={expiryLabel(snippet.expiresAt)}
        shares={shares}
      />
    </>
  );
}

function Skeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-6">
      <div className="h-12 w-72 rounded-xl bg-surface-muted" />
      <div className="h-96 rounded-2xl border border-border bg-surface" />
    </div>
  );
}
