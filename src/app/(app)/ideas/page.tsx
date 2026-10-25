import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IdeasView } from "@/components/ideas/ideas-view";
import { getIdeas } from "@/server/data/ideas-data";

export const metadata: Metadata = { title: "Ideias" };

export default function IdeasPage() {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
      <PageHeader label="Ideias" title="Captura rápida" />
      <Suspense fallback={<IdeasSkeleton />}>
        <Ideas />
      </Suspense>
    </div>
  );
}

async function Ideas() {
  const ideas = await getIdeas();
  return <IdeasView ideas={ideas} />;
}

function IdeasSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-6">
      <div className="h-28 rounded-3xl border border-border bg-surface" />
      <div className="h-10 rounded-xl bg-surface-muted" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-40 rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
